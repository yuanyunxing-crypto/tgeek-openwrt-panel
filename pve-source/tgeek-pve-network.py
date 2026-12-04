"""Whitelisted TGEEK PVE network metadata; never changes a VM or host network."""
import ipaddress
import json
import pathlib
import re
import socket
import subprocess
import tempfile
import time

CONFIG = pathlib.Path('/var/cache/tgeek-pve-exporter/topology.json')
NAME = re.compile(r'^[a-zA-Z0-9_.:@-]{1,64}$')
MAC = re.compile(r'^[0-9a-f]{2}(?::[0-9a-f]{2}){5}$')


def bounded(path, limit=65536):
    try:
        with pathlib.Path(path).open('r') as stream:
            value = stream.read(limit + 1)
        return value if len(value) <= limit else ''
    except (OSError, ValueError):
        return ''


def config_snapshot(qemu='/etc/pve/qemu-server', lxc='/etc/pve/lxc', now=None):
    result = {'at': int(time.time() if now is None else now), 'guests': [], 'partial': False}
    for kind, directory in [('qemu', qemu), ('lxc', lxc)]:
        for path in sorted(pathlib.Path(directory).glob('*.conf')):
            if not path.stem.isdigit():
                continue
            if len(result['guests']) >= 64:
                result['partial'] = True
                break
            guest = {'vmid': int(path.stem), 'type': kind, 'name': '', 'nics': [], 'passthrough': []}
            for line in bounded(path).splitlines():
                # PENDING and named snapshot sections describe other states.
                # Only the leading, active configuration may identify a live NIC.
                if re.match(r'^\s*\[', line):
                    break
                identity = re.search(r'(?:^|,)uuid=([0-9a-fA-F-]{36})(?:,|$)', line.split(':', 1)[1].strip()) if line.startswith('smbios1:') else None
                if identity and re.fullmatch(r'[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}', identity[1]):
                    guest['uuid'] = identity[1].lower()
                if line.startswith(('name:', 'hostname:')):
                    guest['name'] = ''.join(c for c in line.split(':', 1)[1].strip() if ord(c) >= 32)[:96]
                match = re.match(r'^net([0-9]+):\s*(.*)$', line)
                if match and len(guest['nics']) < 16:
                    parts = [part.strip() for part in match[2].split(',')]
                    fields = dict(part.split('=', 1) for part in parts if '=' in part)
                    # qm.conf supports both <model>=<MAC> and macaddr=<MAC>.
                    # The model list is deliberately not hardcoded.
                    first = parts[0].split('=', 1)
                    model_mac = first[1] if len(first) == 2 and NAME.fullmatch(first[0]) and MAC.fullmatch(first[1].lower()) else ''
                    address = fields.get('hwaddr', '') if kind == 'lxc' else fields.get('macaddr', model_mac)
                    address = address.lower()
                    bridge = fields.get('bridge', '')
                    if not MAC.fullmatch(address) or not NAME.fullmatch(bridge):
                        continue
                    nic = {'net': 'net' + match[1], 'mac': address, 'bridge': bridge, 'disabled': fields.get('link_down') == '1'}
                    tag = fields.get('tag', '')
                    if tag.isdigit() and 1 <= int(tag) <= 4094:
                        nic['vlan'] = int(tag)
                    trunks = fields.get('trunks', '')
                    if len(trunks) <= 160 and re.fullmatch(r'[0-9;-]+', trunks):
                        nic['trunks'] = trunks
                    guest['nics'].append(nic)
                # Keep identifiers only; never return whole hostpci/VM config lines.
                pci = re.match(r'^hostpci[0-9]+:\s*(?:host=)?((?:[0-9a-fA-F]{4}:)?[0-9a-fA-F]{2}:[0-9a-fA-F]{2}(?:\.[0-7])?)', line)
                if pci and len(guest['passthrough']) < 16:
                    guest['passthrough'].append(pci[1].lower())
            result['guests'].append(guest)
    return result


def command_json(args):
    # Bound process time and output reads. No shell, per-guest processes or remote contexts.
    try:
        with tempfile.TemporaryFile() as output:
            completed = subprocess.run(args, stdout=output, stderr=subprocess.DEVNULL, timeout=2, check=False)
            output.seek(0)
            data = output.read(262145)
        if completed.returncode or len(data) > 262144:
            return None
        value = json.loads(data)
        return value if isinstance(value, list) else None
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def topology(sysnet='/sys/class/net', config=CONFIG, now=None, links=None, addresses=None, vlans=None):
    now = int(time.time() if now is None else now)
    links = command_json(['ip', '-j', '-d', 'link', 'show']) if links is None else links
    addresses = command_json(['ip', '-j', 'address', 'show']) if addresses is None else addresses
    vlans = command_json(['bridge', '-j', 'vlan', 'show']) if vlans is None else vlans
    out = {'schema': 1, 'at': now, 'host': socket.gethostname()[:96], 'interfaces': [], 'guests': [], 'config_fresh': False}
    address_map = {}
    for row in (addresses or [])[:192]:
        if not isinstance(row, dict) or not NAME.fullmatch(str(row.get('ifname', ''))):
            continue
        values = []
        for item in row.get('addr_info', [])[:16]:
            try:
                prefix = ipaddress.ip_interface(str(item['local']) + '/' + str(item['prefixlen']))
                if not prefix.ip.is_loopback:
                    values.append(str(prefix))
            except (KeyError, TypeError, ValueError):
                pass
        address_map[row['ifname']] = values
    indices = {row.get('ifindex'): row.get('ifname') for row in (links or []) if isinstance(row, dict)}
    for row in (links or [])[:192]:
        if not isinstance(row, dict):
            continue
        name = str(row.get('ifname', ''))
        if name == 'lo' or not NAME.fullmatch(name):
            continue
        path = pathlib.Path(sysnet) / name
        info = row.get('linkinfo') if isinstance(row.get('linkinfo'), dict) else {}
        kind = info.get('info_kind', '')
        item = {'name': name, 'kind': kind, 'up': row.get('operstate') == 'UP', 'addresses': address_map.get(name, [])}
        mac = str(row.get('address', '')).lower()
        if MAC.fullmatch(mac):
            item['mac'] = mac
        for key, source in [('master', row.get('master')), ('lower', row.get('link') or indices.get(row.get('link_index')))]:
            if isinstance(source, int):
                source = indices.get(source)
            if isinstance(source, str) and NAME.fullmatch(source):
                item[key] = source
        data = info.get('info_data') if isinstance(info.get('info_data'), dict) else {}
        if kind == 'vlan' and isinstance(data.get('id'), int) and 1 <= data['id'] <= 4094:
            item['vlan'] = data['id']
        item['physical'] = (path / 'device').exists()
        if kind == 'bridge' or (path / 'bridge').exists():
            item['kind'] = 'bridge'
            try:
                item['members'] = sorted(p.name for p in (path / 'brif').iterdir() if NAME.fullmatch(p.name))[:128]
            except OSError:
                item['members'] = []
        out['interfaces'].append(item)
    for row in (vlans or [])[:192]:
        if not isinstance(row, dict):
            continue
        item = next((i for i in out['interfaces'] if i['name'] == row.get('ifname')), None)
        if item is not None:
            item['vlans'] = [{'vid': v['vlan'], 'pvid': 'PVID' in v.get('flags', []), 'untagged': 'Egress Untagged' in v.get('flags', [])}
                             for v in row.get('vlans', [])[:128] if isinstance(v, dict) and isinstance(v.get('vlan'), int) and 1 <= v['vlan'] <= 4094]
    try:
        snapshot = json.loads(bounded(config, 131072))
    except (ValueError, TypeError):
        snapshot = {}
    at = snapshot.get('at') if isinstance(snapshot, dict) else None
    if isinstance(at, int) and 0 <= now - at <= 100:
        out['config_fresh'] = True
        out['config_at'] = at
        out['config_age'] = now - at
        out['partial'] = snapshot.get('partial') is True
        members = {i['name']: set(i.get('members', [])) for i in out['interfaces'] if i['kind'] == 'bridge'}
        for guest in snapshot.get('guests', [])[:64]:
            if not isinstance(guest, dict) or not isinstance(guest.get('vmid'), int):
                continue
            nics = []
            for n in guest.get('nics', [])[:16]:
                if not isinstance(n, dict) or not MAC.fullmatch(str(n.get('mac', ''))) or not NAME.fullmatch(str(n.get('bridge', ''))) or not re.fullmatch(r'net[0-9]+', str(n.get('net', ''))):
                    continue
                index = n['net'][3:]
                expected = {f'tap{guest["vmid"]}i{index}', f'fwpr{guest["vmid"]}p{index}', f'veth{guest["vmid"]}i{index}'}
                attached = sorted(expected & members.get(n['bridge'], set()))
                nic = {k: n[k] for k in ('net', 'mac', 'bridge', 'vlan', 'trunks', 'disabled') if k in n}
                nic['attached'] = bool(attached) and n.get('disabled') is not True
                nic['attachment_reason'] = 'link_disabled' if n.get('disabled') is True else 'observed' if attached else 'bridge_unavailable' if n['bridge'] not in members else 'member_not_observed'
                if attached:
                    nic['host_interface'] = attached[0]
                nics.append(nic)
            out['guests'].append({'vmid': guest['vmid'], 'type': guest.get('type', 'qemu'), 'name': str(guest.get('name', ''))[:96], 'uuid': guest.get('uuid'), 'nics': nics,
                                  'passthrough': [p for p in guest.get('passthrough', [])[:16] if isinstance(p, str) and re.fullmatch(r'(?:[0-9a-f]{4}:)?[0-9a-f]{2}:[0-9a-f]{2}(?:\.[0-7])?', p)]})
    out['available'] = bool(out['interfaces'])
    return out

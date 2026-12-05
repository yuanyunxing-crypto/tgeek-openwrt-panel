#!/usr/bin/env python3
"""TGEEK read-only PVE temperature exporter. Token auth, private bind, cached and bounded."""
import argparse, importlib.util, ipaddress, json, os, pathlib, re, socket, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

_lock = threading.Lock()
_cache = {"at": 0.0, "body": b""}
_semaphore = threading.BoundedSemaphore(4)
_cpu_previous = {}

def read(path, default=''):
    try: return pathlib.Path(path).read_text().strip()
    except (OSError, ValueError): return default

def kernel_temperatures():
    """Same raw hwmon/thermal records as OpenWrt, without sensors.conf scaling."""
    lines = []
    for hw in sorted(pathlib.Path('/sys/class/hwmon').glob('hwmon*')):
        driver = read(hw / 'name')
        if driver not in ('coretemp', 'k10temp', 'zenpower', 'cpu_thermal',
                          'cpu-thermal', 'soc_thermal', 'nvme', 'drivetemp', 'acpitz') \
                and not driver.startswith(('soc_dts', 'nct', 'it87')):
            continue
        for sensor in sorted(hw.glob('temp*_input')):
            value = read(sensor)
            if not value.lstrip('-').isdigit():
                continue
            base = str(sensor)[:-6]
            label = read(base + '_label')
            if not label:
                if driver == 'nvme' and sensor.name == 'temp1_input': label = 'Composite'
                elif driver == 'drivetemp' and sensor.name == 'temp1_input': label = 'Temperature'
                elif (driver == 'acpitz' or driver.startswith('soc_dts')) and sensor.name == 'temp1_input': label = 'temp1'
                elif driver in ('cpu_thermal', 'cpu-thermal', 'soc_thermal'): label = 'CPU'
            if label and not any(c in label for c in '\t\r\n'):
                lines.append('\t'.join(('TGEEK_TEMP', driver, hw.name, label, value,
                                        read(base + '_crit'), sensor.name)))
    for zone in sorted(pathlib.Path('/sys/class/thermal').glob('thermal_zone*')):
        kind = read(zone / 'type')
        value = read(zone / 'temp')
        if kind in ('x86_pkg_temp', 'cpu-thermal', 'cpu_thermal', 'soc-thermal',
                    'soc_thermal', 'cpu', 'CPU') and value.lstrip('-').isdigit():
            lines.append('\t'.join(('TGEEK_TEMP', 'thermal_cpu', zone.name, kind, value, '', 'temp')))
    return '\n'.join(lines)

def network_ports():
    """Read host NIC link negotiation and byte counters directly from sysfs."""
    ports = []
    for net in sorted(pathlib.Path('/sys/class/net').glob('*')):
        # Device-backed interfaces exclude bridges, bonds, VLANs, and loopback.
        if not (net / 'device').exists():
            continue
        carrier = read(net / 'carrier') == '1'
        speed_text = read(net / 'speed')
        try:
            speed = int(speed_text)
            if speed <= 0 or speed >= 4294967295:
                speed = 0
        except (TypeError, ValueError):
            speed = 0
        duplex = read(net / 'duplex').lower()
        if duplex not in ('full', 'half'):
            duplex = 'unknown'
        counters = {}
        for direction in ('rx', 'tx'):
            try:
                value = int(read(net / 'statistics' / (direction + '_bytes')))
                counters[direction] = value if value >= 0 else None
            except (TypeError, ValueError):
                counters[direction] = None
        ports.append({
            'name': net.name,
            'carrier': carrier,
            'speed': speed,
            'duplex': duplex,
            'rx': counters['rx'],
            'tx': counters['tx'],
        })
    return ports


# The non-root exporter does not read /etc/pve/qemu-server (privileged).
# Installer creates a sanitized MAC/bridge map at installation time. The map
# contains no credentials and is regenerated explicitly after VM network changes.
VM_MAP = pathlib.Path('/var/cache/tgeek-pve-exporter/vm-links.json')
_NETWORK_MODULE = pathlib.Path(__file__).with_name('tgeek-pve-network.py')
network_topology = None
_network_state = 'module_missing'
if _NETWORK_MODULE.is_file():
    try:
        spec = importlib.util.spec_from_file_location('tgeek_pve_network', _NETWORK_MODULE)
        network_topology = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(network_topology)
        _network_state = 'ok'
    except Exception:
        network_topology = None
        _network_state = 'module_load_failed'


def collect_network_topology():
    if network_topology is None:
        return {'available': False, 'reason_code': _network_state}
    try:
        value = network_topology.topology()
        if not isinstance(value, dict):
            return {'available': False, 'reason_code': 'invalid_topology'}
        if len(json.dumps(value)) > 180000:
            return {'available': False, 'partial': True, 'reason_code': 'metadata_limit'}
        return value
    except Exception:
        # Static code only. Do not expose exception text or private file paths.
        return {'available': False, 'reason_code': 'collector_failed'}


def generate_vm_snapshot(config_dir='/etc/pve/qemu-server'):
    entries = []
    for conf in sorted(pathlib.Path(config_dir).glob('*.conf')):
        if not conf.stem.isdigit():
            continue
        for line in read(conf).splitlines():
            match = re.match(r'^net([0-9]+):\s*(.*)$', line)
            if not match:
                continue
            name = 'net' + match.group(1)
            setting = match.group(2)
            mac_match = re.search(r'(?:^|,)\s*(?:virtio|e1000|e1000e|rtl8139|vmxnet3)=([0-9a-fA-F:]{17})(?:,|$)', setting)
            bridge_match = re.search(r'(?:^|,)\s*bridge=([a-zA-Z0-9_.-]+)(?:,|$)', setting)
            if mac_match and bridge_match:
                # PVE netN rate is expressed in MB/s, not Mbps. Missing rate is unlimited
                # at the PVE NIC-config layer; do not infer actual maximum throughput.
                rate_match = re.search(r'(?:^|,)\s*rate=([0-9]+(?:\.[0-9]+)?)(?:,|$)', setting)
                rate = float(rate_match.group(1)) if rate_match else None
                if rate is not None and not (0 <= rate <= 100000):
                    continue
                entries.append({'vmid': int(conf.stem), 'net': name,
                                'mac': mac_match.group(1).lower(), 'bridge': bridge_match.group(1),
                                'rate_mbps': round(rate * 8, 2) if rate else None})
    return entries

def mapped_vm_links(sysroot='/sys/class/net', snapshot=VM_MAP):
    try:
        entries = json.loads(snapshot.read_text())
    except (OSError, ValueError):
        return []
    if not isinstance(entries, list):
        return []
    ports = {p['name']: p for p in network_ports()}
    mapped = []
    for entry in entries[:256]:
        if not isinstance(entry, dict):
            continue
        mac = str(entry.get('mac', '')).lower()
        bridge = str(entry.get('bridge', ''))
        net = str(entry.get('net', ''))
        if not re.fullmatch(r'[0-9a-f]{2}(?::[0-9a-f]{2}){5}', mac):
            continue
        if not re.fullmatch(r'[a-zA-Z0-9_.-]{1,32}', bridge) or not re.fullmatch(r'net[0-9]+', net):
            continue
        # Only a *single* physical port in a bridge permits an unambiguous
        # physical uplink association. Bonds and ambiguous bridges report unresolved.
        brif = pathlib.Path(sysroot) / bridge / 'brif'
        candidates = []
        if brif.is_dir():
            try:
                candidates = [p.name for p in brif.iterdir() if p.name in ports]
            except OSError:
                pass
        # Ensure the expected VM netN still terminates on this bridge.
        # PVE firewall-enabled NIC uses fwpr<vmid>p<N>, otherwise tap<vmid>i<N>.
        vmid = entry.get('vmid')
        index = int(net[3:])
        attachment = ({f'fwpr{vmid}p{index}', f'tap{vmid}i{index}'})
        attached = bool(brif.is_dir() and any((brif / item).exists() for item in attachment))
        unique = candidates[0] if len(candidates) == 1 and attached else None
        port = ports.get(unique) if unique else None
        mapped.append({'vmid': entry.get('vmid'), 'net': net, 'mac': mac,
                       'bridge': bridge, 'resolved': bool(port),
                       'rate_configured': 'rate_mbps' in entry and attached,
                       'rate_mbps': entry.get('rate_mbps'),
                       'nic': unique, 'carrier': port['carrier'] if port else None,
                       'speed': port['speed'] if port else None,
                       'duplex': port['duplex'] if port else None})
    return mapped

def cpu_snapshot():
    """Total and idle jiffies, grouped by Linux logical CPU."""
    result = {}
    for line in read('/proc/stat').splitlines():
        parts = line.split()
        if not parts or not (parts[0] == 'cpu' or (parts[0].startswith('cpu') and parts[0][3:].isdigit())):
            continue
        try:
            values = [int(x) for x in parts[1:]]
        except ValueError:
            continue
        if len(values) >= 4:
            # iowait is idle time for CPU utilization; don't count it as busy.
            result[parts[0]] = (sum(values[:8]), values[3] + (values[4] if len(values) > 4 else 0))
    return result

def cpu_metrics():
    """Calculate deltas from the previous exporter sample; never infer from uptime."""
    current = cpu_snapshot()
    with _lock:
        previous = dict(_cpu_previous)
    # A fresh exporter has no prior counters. The LuCI overview may make only
    # one RPC call after opening: obtain a real initial delta instead of
    # returning null for every core until a second browser request arrives.
    if not previous or not any(key in previous for key in current):
        previous = current
        time.sleep(0.35)
        current = cpu_snapshot()
    with _lock:
        _cpu_previous.clear()
        _cpu_previous.update(current)
    def percent(key):
        old = previous.get(key)
        new = current.get(key)
        if not old or not new:
            return None
        total = new[0] - old[0]
        idle = new[1] - old[1]
        return round(max(0.0, min(100.0, (total - idle) * 100.0 / total)), 1) if total > 0 else None
    groups = {}
    for key in current:
        if key == 'cpu':
            continue
        n = key[3:]
        topology = pathlib.Path('/sys/devices/system/cpu') / key / 'topology'
        package = read(topology / 'physical_package_id', '0')
        core_id = read(topology / 'core_id', n)
        group = f'{package}:{core_id}'
        groups.setdefault(group, []).append((int(n), percent(key)))
    cores = []
    for key, entries in groups.items():
        rates = [rate for _, rate in entries if rate is not None]
        cores.append({'package': int(key.split(':')[0]) if key.split(':')[0].lstrip('-').isdigit() else 0,
                      'id': int(key.split(':')[1]) if key.split(':')[1].lstrip('-').isdigit() else min(i for i, _ in entries),
                      'logical': sorted(i for i, _ in entries),
                      'usage': round(sum(rates) / len(rates), 1) if rates else None})
    cores.sort(key=lambda c: (c['package'], c['id']))
    meminfo = {}
    for line in read('/proc/meminfo').splitlines():
        name, _, tail = line.partition(':')
        try: meminfo[name] = int(tail.strip().split()[0])
        except (ValueError, IndexError): pass
    total = meminfo.get('MemTotal', 0)
    available = meminfo.get('MemAvailable', meminfo.get('MemFree', 0))
    memory = round(100.0 * (total - available) / total, 1) if total else None
    return {'usage': percent('cpu'), 'cores': cores, 'memory_percent': memory}

def structured_temperatures():
    """Read labelled host hwmon sensors. Never infer a per-core temperature."""
    package = None
    cores = {}
    nvme = None
    for hw in sorted(pathlib.Path('/sys/class/hwmon').glob('hwmon*')):
        driver = read(hw / 'name')
        if driver not in ('coretemp', 'nvme', 'k10temp', 'zenpower'):
            continue
        for sensor in sorted(hw.glob('temp*_input')):
            raw = read(sensor)
            try:
                val = float(raw) / 1000
            except ValueError:
                continue
            if not (-20 <= val <= 130):
                continue
            label = read(str(sensor)[:-6] + '_label')
            if driver == 'coretemp':
                if label == 'Package id 0' and package is None:
                    package = val
                elif label.startswith('Core ') and label[5:].isdigit():
                    cores.setdefault(label[5:], val)
            elif driver == 'nvme' and nvme is None and (label == 'Composite' or (not label and sensor.name == 'temp1_input')):
                nvme = val
            elif driver in ('k10temp', 'zenpower') and label in ('Tdie', 'Tctl') and package is None:
                package = val
    return {'package': package, 'cores': cores, 'nvme': nvme}

def payload():
    now = time.monotonic()
    with _lock:
        if _cache['body'] and now - _cache['at'] < 5:
            return _cache['body']
    try:
        result = subprocess.run(['sensors'], timeout=2, capture_output=True, text=True, check=False)
        sensor_text = result.stdout[:16000]
    except (OSError, subprocess.TimeoutExpired):
        sensor_text = ''
    sensor_text += '\n\n' + kernel_temperatures()
    try: uptime = float(read('/proc/uptime', '0').split()[0])
    except (ValueError, IndexError): uptime = 0.0
    topology = collect_network_topology()
    body = json.dumps({'host': socket.gethostname(), 'time': uptime, 'sensors': sensor_text,
                       'ports': network_ports(), 'vm_links': mapped_vm_links(), 'cpu': cpu_metrics(),
                       'temperatures': structured_temperatures(), 'schema_version': 3,
                       'topology': topology}, separators=(',', ':'), ensure_ascii=True).encode()
    with _lock: _cache.update(at=now, body=body)
    return body

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--snapshot-vm-links', action='store_true')
    p.add_argument('--bind'); p.add_argument('--port', type=int, default=18765)
    p.add_argument('--allow')
    # Keep compatibility with manual invocations, while systemd now supplies
    # TOKEN via the protected EnvironmentFile instead of exposing it in argv.
    p.add_argument('--token', default=os.environ.get('TOKEN', ''))
    a=p.parse_args()
    if a.snapshot_vm_links:
        # privileged one-shot execution ONLY by PVE operator/installer
        if os.geteuid() != 0:
            p.error('更新虚拟网卡映射需要 root')
        entries = generate_vm_snapshot()
        VM_MAP.parent.mkdir(parents=True, exist_ok=True)
        os.chmod(VM_MAP.parent, 0o755)
        tmp = VM_MAP.with_suffix('.tmp')
        tmp.write_text(json.dumps(entries, separators=(',', ':')) + '\n')
        os.chmod(tmp, 0o644)
        os.replace(tmp, VM_MAP)
        if network_topology:
            snapshot = network_topology.config_snapshot()
            target = network_topology.CONFIG
            temporary = target.with_suffix('.tmp')
            temporary.write_text(json.dumps(snapshot, separators=(',', ':')) + '\n')
            os.chmod(temporary, 0o644)
            os.replace(temporary, target)
        print('VM NIC snapshot entries:', len(entries))
        return
    try:
        bind=ipaddress.ip_address(a.bind); allowed=ipaddress.ip_address(a.allow)
    except ValueError: p.error('bind/allow 必须是 IP 地址')
    if bind.is_unspecified or not (bind.is_private or bind.is_link_local): p.error('bind 必须是明确的内网/链路本地 IP，禁止通配或公网地址')
    if not (1 <= a.port <= 65535): p.error('端口无效')
    if len(a.token) < 32: p.error('API Token 至少 32 个字符')
    class Server(ThreadingHTTPServer):
        daemon_threads=True
        request_queue_size=16
        def get_request(self):
            sock, addr=super().get_request(); sock.settimeout(3); return sock,addr
    class Handler(BaseHTTPRequestHandler):
        protocol_version='HTTP/1.1'
        def do_GET(self):
            try: client=ipaddress.ip_address(self.client_address[0])
            except ValueError: client=None
            if client != allowed:
                self.send_error(403); return
            if self.path not in ('/health','/metrics'):
                self.send_error(404); return
            if self.headers.get('Authorization','') != 'Bearer '+a.token:
                self.send_error(401); return
            if not _semaphore.acquire(blocking=False):
                self.send_error(503, 'busy'); return
            try:
                if self.path == '/health': body=b'OK\n'; typ='text/plain; charset=utf-8'
                else: body=payload(); typ='application/json'
                self.send_response(200); self.send_header('Content-Type',typ)
                self.send_header('Content-Length',str(len(body))); self.send_header('Cache-Control','no-store')
                self.send_header('X-Content-Type-Options','nosniff'); self.send_header('Connection','close')
                self.end_headers(); self.wfile.write(body)
            finally: _semaphore.release()
        def log_message(self, fmt, *args): pass
    Server((str(bind),a.port),Handler).serve_forever()
if __name__=='__main__': main()

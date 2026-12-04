'use strict';

'require baseclass';

'require fs';

'require poll';
'require tgeek.overview as overview';



const readSensors = '/usr/libexec/tgeek-panel-sensors';
const readCpu = '/usr/libexec/tgeek-panel-cpu';
const readPve = '/usr/libexec/tgeek-panel-pve';



// Keep CPU, ACPI, SoC and disk identities separate. Raw hwmon wins per driver.
function parseSensors(output) {
    const readings = { packages: [], cores: [], amd: [], boards: [], drives: [], nics: [], soc: [], sata: [], thermal: [] };
    const raw = [];
    const drivers = new Set();
    const classify = (driver, label) => {
        if (driver === 'coretemp' && /^Package id \d+$/.test(label)) return 'packages';
        if (driver === 'coretemp' && /^Core \d+$/.test(label)) return 'cores';
        if (/^(k10temp|zenpower)$/.test(driver) && /^(Tdie|Tctl|CPU)$/.test(label)) return 'amd';
        if (/^(cpu_thermal|cpu-thermal|soc_thermal|thermal_cpu)$/.test(driver)) return 'thermal';
        if (driver === 'nvme' && label === 'Composite') return 'drives';
        if (/^soc_dts\d+$/.test(driver) && label === 'temp1') return 'soc';
        if (/^(sata-smart|drivetemp)$/.test(driver) && /^(Temperature|temp1)$/.test(label)) return 'sata';
        if (/^r8169/.test(driver) && label === 'temp1') return 'nics';
        if ((driver === 'acpitz' && label === 'temp1') ||
            /^(motherboard(?: temp(?:erature)?)?|mainboard|system(?: temp(?:erature)?)?|systin|board temp(?:erature)?)$/i.test(label)) return 'boards';
        return null;
    };
    const valid = (key, value) => Number.isFinite(value) &&
        (['packages', 'cores', 'amd', 'thermal'].includes(key) ? value >= 1 && value <= 115 : value > -50 && value <= 150);
    for (const line of output.split('\n')) {
        const [tag, driver, chip, label, milli, crit, input] = line.replace(/\r$/, '').split('\t');
        if (tag !== 'TGEEK_TEMP' || !/^-?\d+$/.test(milli || '')) continue;
        const key = classify(driver, label);
        const value = Number(milli) / 1000;
        if (!key || !valid(key, value)) continue;
        drivers.add(driver);
        raw.push({ key, chip: driver + '-hwmon-' + chip, label, value,
            critical: /^\d+$/.test(crit || '') && Number(crit) > 0 ? Number(crit) / 1000 : null,
            source: chip + '/' + input });
    }
    const seen = new Set();
    for (const item of raw) {
        const identity = item.chip + ':' + item.source;
        if (!seen.has(identity)) { readings[item.key].push(item); seen.add(identity); }
    }
    // Backward compatible with older PVE exporters and SATA SMART cache text.
    for (const block of output.trim().split(/\n\s*\n/)) {
        const [header, ...lines] = block.trim().split('\n');
        const chip = header.trim();
        const driver = chip.startsWith('sata-smart-') ? 'sata-smart' :
            chip.startsWith('cpu-thermal-') ? 'cpu-thermal' : chip.split('-')[0];
        if (drivers.has(driver)) continue;
        for (const line of lines) {
            const match = line.match(/^\s*([^:]+):\s*([+-]?\d+(?:\.\d+)?)\s*(?:[°*]\s*)?C\b/);
            if (!match) continue;
            const label = match[1].trim();
            const key = classify(driver, label);
            const value = Number(match[2]);
            if (!key || !valid(key, value)) continue;
            const limit = line.match(/\bcrit\s*=\s*([+-]?\d+(?:\.\d+)?)\s*(?:[°*]\s*)?C\b/);
            const identity = chip + ':' + label;
            if (seen.has(identity)) continue;
            readings[key].push({ chip, label, value, critical: limit ? Number(limit[1]) : null });
            seen.add(identity);
        }
    }
    return readings;
}

// Multiple disks per device, with explicit source and stale flags.
function parseDiskTemps(output) {
    const found = new Map();
    for (const line of String(output || '').split('\n')) {
        const cells = line.replace(/\r$/, '').split('\t');
        if (cells.length < 6 || cells[0] !== 'TGEEK_DISK') continue;
        const [, device, bus, model, milli, freshness] = cells;
        if (!/^[a-zA-Z0-9_.-]+$/.test(device) ||
            !/^(NVMe|SATA\/mSATA)$/.test(bus) || !/^\d+$/.test(milli)) continue;
        const value = Number(milli) / 1000;
        if (!Number.isFinite(value) || value < 1 || value > 120) continue;
        found.set(bus + ':' + device, {device, bus, model: model.slice(0,64), value,
            stale: freshness !== 'current'});
    }
    return [...found.values()].sort((a,b) => a.bus.localeCompare(b.bus) ||
        a.device.localeCompare(b.device, undefined, {numeric: true}));
}
function disksNode(output, readouts) {
    const disks = parseDiskTemps(output);
    if (!disks.length && readouts && readouts.drives && readouts.drives.length) {
        for (const d of readouts.drives) {
            if (d.label === 'Composite') disks.push({device:d.chip, bus:'NVMe',
                model:'NVMe', value:d.value, stale:false});
        }
    }
    return E('section', {class:'tgeek-disk-temperatures'}, [
        E('h4', {}, '硬盘与 NVMe 温度'),
        ...(disks.length ? disks.map(d => E('div', {class:'tgeek-disk-row'}, [
            E('span', {}, d.bus + ' · ' + d.device + ' · ' + d.model),
            E('strong', {}, d.value.toFixed(1) + '°C' + (d.stale ? '（上次检测）' : ''))
        ])) : [E('p', {class:'tgeek-meta'}, '未检测到可读取温度的磁盘')])
    ]);
}

function cpuPrimary(readings) {
    return readings.packages.find(item => item.label === 'Package id 0') || readings.packages[0] ||
        readings.amd.find(item => item.label === 'Tdie') || readings.amd[0] ||
        readings.thermal[0] || (readings.cores.length ? {
            ...readings.cores.reduce((a, b) => a.value >= b.value ? a : b),
            label: '最高核心温度（无封装测点）'
        } : null);
}

const formatTemp = value => value.toFixed(1) + ' °C';



function card(title, readings) {

    return E('section', { class: 'tgeek-card' }, [

        E('h3', {}, title),

        ...(readings.length ? readings.map(item => {

            const critical = item.critical !== null && item.value >= item.critical;

            return E('div', { class: 'tgeek-reading' }, [

                E('strong', {}, formatTemp(item.value)),

                E('small', {}, item.chip + ' · ' + item.label),

                ...(critical ? [E('span', { class: 'tgeek-alert' },

                    '达到临界温度 ' + formatTemp(item.critical))] : [])

            ]);

        }) : [E('p', {}, '未读取到')])

    ]);

}



function chart(samples) {

    if (samples.length < 2) return E('p', {}, '等待更多温度采样…');

    const canvas = E('canvas', {

        width: 720, height: 220, style: 'width:100%;height:auto',

        'aria-label': '最近十次温度采样，横轴为时间，纵轴为摄氏度'

    });

    const ctx = canvas.getContext('2d');

    if (!ctx) return canvas;

    const values = samples.filter(sample => sample.value !== null).map(sample => sample.value);

    if (!values.length) return E('p', {}, '等待有效温度采样…');

    const min = Math.floor(Math.min(...values)) - 2;

    const max = Math.ceil(Math.max(...values)) + 2;

    const start = samples[0].time;

    const duration = Math.max(1, samples[samples.length - 1].time - start);

    const x = time => 66 + 592 * (time - start) / duration;

    const y = value => 166 - 138 * (value - min) / (max - min);



    ctx.font = '14px sans-serif';

    ctx.fillStyle = getComputedStyle(document.body).color;

    ctx.strokeStyle = 'rgba(128,128,128,.45)';

    ctx.textAlign = 'right';

    for (let i = 0; i <= 4; i++) {

        const value = min + (max - min) * i / 4;

        const row = y(value);

        ctx.beginPath();

        ctx.moveTo(66, row);

        ctx.lineTo(658, row);

        ctx.stroke();

        ctx.fillText(value.toFixed(1) + '°C', 60, row + 5);

    }

    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() || getComputedStyle(document.body).color;

    ctx.lineWidth = 2;

    ctx.beginPath();

    let connected = false;

    for (const sample of samples) {

        if (sample.value === null) {

            connected = false;

            continue;

        }

        if (connected) ctx.lineTo(x(sample.time), y(sample.value));

        else ctx.moveTo(x(sample.time), y(sample.value));

        connected = true;

    }

    ctx.stroke();

    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() || getComputedStyle(document.body).color;

    for (const sample of samples) {

        if (sample.value === null) continue;

        ctx.beginPath();

        ctx.arc(x(sample.time), y(sample.value), 3, 0, 2 * Math.PI);

        ctx.fill();

    }

    ctx.fillStyle = getComputedStyle(document.body).color;

    ctx.textAlign = 'center';

    ctx.fillText(new Date(start).toLocaleTimeString(), 66, 195);

    ctx.fillText(new Date(start + duration).toLocaleTimeString(), 658, 195);

    return canvas;

}



function counterBytes(value) {

    return typeof value === 'string' && /^\d+$/.test(value) ? BigInt(value) : null;

}



function formatBytes(bytes) {

    if (bytes === null) return '—';

    let amount = Number(bytes);

    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'EiB'];

    let unit = 0;

    while (amount >= 1024 && unit < units.length - 1) {

        amount /= 1024;

        unit++;

    }

    return amount.toFixed(unit ? 2 : 0) + ' ' + units[unit];

}



function networkSample(output, previous) {
    const wanNames = new Set(output.split('\n').filter(line => line.startsWith('TGEEK_WAN\t')).map(line => line.split('\t')[1]));

    const timeLine = output.match(/^TGEEK_TIME\t(\d+(?:\.\d+)?)$/m);

    const time = timeLine ? Number(timeLine[1]) : null;

    const interfaces = [];

    const ports = [];

    const counters = {};

    const wanDevices = new Map();
    const details = [];
    const portDetails = [];
    const interfaceInfo = new Map();
    const linkBase = new Map();
    const physicalLinks = new Map();
    for (const line of output.split('\n')) {
        const f = line.split('\t');
        if (f[0] === 'TGEEK_LINK_BASE' && f.length >= 5)
            linkBase.set(f[1], { underlay: f[2], root: f[3], mac: (f[4] || '').toLowerCase() });
        if (f[0] === 'TGEEK_LINK' && f.length >= 7)
            physicalLinks.set(f[1], { nic: f[2], carrier: f[3], speed: Number(f[4]), duplex: f[5], mac: (f[6] || '').toLowerCase() });
    }

    for (const line of output.split('\n')) {
        if (line.startsWith('TGEEK_IF_INFO\t')) {
            const [, name, proto, ipv4] = line.split('\t');
            interfaceInfo.set(name, { proto, ipv4 });
        }
    }

    for (const line of output.split('\n')) {

        const [type, ...fields] = line.split('\t');

        if (type === 'TGEEK_PORT') {

            const [name, carrier, speed, duplex] = fields;

            portDetails.push({ name, carrier, speed, duplex });
            ports.push([name, carrier === '1' ? '已连接' : carrier === '0' ? '未连接' : '未知',

                Number(speed) > 0 ? speed + ' Mbps' : '—',

                duplex === 'full' ? '全双工' : duplex === 'half' ? '半双工' : '—']);

        } else if (type === 'TGEEK_IF') {

            const [name, device, l3, up, age, index, rx, tx, members] = fields;

            const received = counterBytes(rx);

            const sent = counterBytes(tx);

            if ((wanNames.has(name) || (!wanNames.size && /^wan\d*$/.test(name))) && up === 'true' && l3 && received !== null && sent !== null)

                wanDevices.set(l3, [received, sent]);

            let down = '—';

            let upload = '—';

            if (up === 'true' && time !== null && index && /^\d+$/.test(rx) && /^\d+$/.test(tx)) {

                const current = { time, device, l3, index, age: age ? Number(age) : null, rx: Number(rx), tx: Number(tx) };

                counters[name] = current;

                const old = previous[name];

                if (old && old.device === device && old.l3 === l3 && old.index === index &&

                    (current.age === null || old.age === null || current.age >= old.age) &&

                    current.rx >= old.rx && current.tx >= old.tx && time > old.time) {

                    const factor = 8 / ((time - old.time) * 1e6);

                    down = ((current.rx - old.rx) * factor).toFixed(2);

                    upload = ((current.tx - old.tx) * factor).toFixed(2);

                }

            }

            details.push({ name, device, l3, up, age: Number(age), index, rx: received, tx: sent,
                down: down === '—' ? null : Number(down), upload: upload === '—' ? null : Number(upload),
                isWan: wanNames.has(name) || (!wanNames.size && /^wan\d*$/.test(name)),
                ...interfaceInfo.get(name), linkBase: linkBase.get(name) || null,
                physicalLink: physicalLinks.get(device) || null });
            interfaces.push([name.toUpperCase(), device ? device + (members ? '（' + members + '）' : '') : '—',

                l3 || '—', up === 'true' ? '已启用' : '未启用', down, upload, formatBytes(received), formatBytes(sent)]);

        }

    }

    const wanTotals = wanDevices.size ? [...wanDevices.values()].reduce(

        ([rx, tx], [received, sent]) => [rx + received, tx + sent], [0n, 0n]) : null;

    return { interfaces, ports, counters, wanTotals, details, portDetails };

}



function networkTable(headers, rows) {

    return E('div', { style: 'overflow-x:auto' }, E('table', { class: 'table' }, [

        E('tr', { class: 'tr table-titles' }, headers.map(label => E('th', { class: 'th' }, label))),

        ...rows.map(row => E('tr', { class: 'tr' }, row.map(value => E('td', { class: 'td' }, value))))

    ]));

}



function deviceRates(output, state) {
    const sample = output.match(/^TGEEK_DEVICE_SAMPLE\t([^\t\n]+)\t(\d+(?:\.\d+)?)$/m);
    const rates = new Map();
    const counters = new Map();
    const status = output.match(/^TGEEK_DEVICE_STATUS\t(complete|partial)\t(\d+)$/m);
    if (!sample || !status || status[1] !== 'complete' || output.includes('TGEEK_DEVICE_UNAVAILABLE'))
        return { ready: false, elapsed: 0, rates, counters: state.counters };
    const epoch = sample[1], time = Number(sample[2]);
    const elapsed = state.epoch === epoch && state.time !== null ? time - state.time : 0;
    for (const line of output.split('\n')) {
        if (!line.startsWith('TGEEK_DEVICE_BYTES\t')) continue;
        const [, mac, received, sent] = line.split('\t');
        const rx = counterBytes(received), tx = counterBytes(sent);
        if (rx === null || tx === null) continue;
        counters.set(mac, [rx, tx]);
        const old = state.counters.get(mac);
        if (elapsed > 0 && elapsed <= 30 && old && rx >= old[0] && tx >= old[1])
            rates.set(mac, [rx - old[0], tx - old[1]]);
    }
    state.epoch = epoch;
    state.time = time;
    state.counters = counters;
    return { ready: true, elapsed, rates, counters };
}

function lanDevices(output, flowState, stale) {
    const names = new Map(), devices = new Map();
    for (const line of output.split('\n')) {
        const [type, key, value, status] = line.split('\t');
        if (type === 'TGEEK_LEASE') names.set(key, value);
        if (type !== 'TGEEK_NEIGH' || !/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/.test(key || '')) continue;
        const d = devices.get(key) || { mac: key, ips: new Set(), evidence: false, failed: false };
        if (value) d.ips.add(value);
        if (['REACHABLE', 'PERMANENT'].includes(status)) d.evidence = true;
        if (status === 'FAILED') d.failed = true;
        devices.set(key, d);
    }
    const { ready, elapsed, rates, counters } = stale ?
        { ready: false, elapsed: 0, rates: new Map(), counters: flowState.counters } :
        deviceRates(output, flowState);
    const ranked = [...devices.values()].map(device => {
        const delta = rates.get(device.mac);
        const recentTraffic = delta && delta[0] + delta[1] > 0n;
        const status = stale ? '数据过期' :
            device.evidence || recentTraffic ? '在线' : device.failed ? '离线' : '未确认';
        const speed = ready && elapsed > 0 && elapsed <= 30 && delta ?
            delta.map(x => formatRate(Number(x) / elapsed)) : ['—', '—'];
        const total = ready ? counters.get(device.mac) : flowState.counters.get(device.mac);
        return { name: names.get(device.mac) || '—', ip: [...device.ips].filter(x => x.indexOf(':') < 0).concat([...device.ips].filter(x => x.indexOf(':') >= 0)).join(', '),
            mac: device.mac, status, down: speed[0], up: speed[1], totalRx: total ? formatBytes(total[0]) : '—',
            totalTx: total ? formatBytes(total[1]) : '—', activity: delta ? delta[0] + delta[1] : 0n };
    });
    ranked.sort((a,b) => a.activity === b.activity ? a.mac.localeCompare(b.mac) : (a.activity > b.activity ? -1 : 1));
    return { rows: ranked, ready, elapsed, online: ranked.filter(d => d.status === '在线').length };
}

function formatRate(bytesPerSecond) {
    if (!Number.isFinite(bytesPerSecond) || bytesPerSecond < 0) return '—';
    const units = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
    let n = bytesPerSecond, i = 0;
    while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
    return n.toFixed(i ? 2 : 0) + ' ' + units[i];
}

function networkCards(network, stale, pveData) {
    const wan = network.details.filter(x => x.isWan);
    const unique = new Map();
    for (const d of wan) if (d.l3 && !unique.has(d.l3)) unique.set(d.l3, d);
    const live = [...unique.values()].filter(x => x.up === 'true');
    const down = !stale && live.length && live.every(x => x.down !== null) ?
        live.reduce((sum, x) => sum + x.down, 0) * 125000 : null;
    const up = !stale && live.length && live.every(x => x.upload !== null) ?
        live.reduce((sum, x) => sum + x.upload, 0) * 125000 : null;
    const header = E('div', { class: 'tgeek-traffic-top' }, [
        E('h3', {}, '网络流量'),
        E('small', {}, '独立 WAN ' + unique.size + ' 条 · 自动发现')
    ]);
    const rateHeader = E('div', { class: 'tgeek-traffic-rates' }, [
        E('div', {}, [E('small', {}, '↓ 下载'), E('strong', {}, down === null ? '—' : formatRate(down))]),
        E('div', {}, [E('small', {}, '↑ 上传'), E('strong', {}, up === null ? '—' : formatRate(up))])
    ]);
    const aggregate = E('p', { class: 'tgeek-meta' }, network.wanTotals ?
        '累计接收 ' + formatBytes(network.wanTotals[0]) + ' · 累计发送 ' + formatBytes(network.wanTotals[1]) :
        'WAN 流量暂不可用');
    const cards = network.details.filter(d => !d.isWan || (d.l3 && unique.get(d.l3) === d)).map(d => {
        const role = d.isWan ? 'WAN' : 'LAN';
        const online = d.up === 'true';
        const duration = online && Number.isFinite(d.age) && d.age >= 0 ?
            Math.floor(d.age / 86400) + '天 ' + Math.floor(d.age % 86400 / 3600) + '小时 ' +
            Math.floor(d.age % 3600 / 60) + '分钟' : '—';
        return E('section', { class: 'tgeek-net-card' }, [
            E('div', { class: 'tgeek-card-heading' }, [E('h4', {}, role + ' · ' + (d.l3 || d.name)),
                E('small', {}, online ? '已连接' : '未连接')]),
            E('div', { class: 'tgeek-net-grid' }, [
                E('div', {}, [E('small', {}, d.proto === 'pppoe' ? '本次拨号在线' : '接口在线时长'), E('b', {}, duration)]),
                E('div', {}, [E('small', {}, 'IPv4 地址'), E('b', {}, d.ipv4 || '—')]),
                E('div', {}, [E('small', {}, '累计接收'), E('b', {}, formatBytes(d.rx))]),
                E('div', {}, [E('small', {}, '累计发送'), E('b', {}, formatBytes(d.tx))]),
                E('div', {}, [E('small', {}, '当前接收 RX'), E('b', {}, !stale && Number.isFinite(d.down) ? formatRate(d.down * 125000) : '等待有效采样')]),
                E('div', {}, [E('small', {}, '当前发送 TX'), E('b', {}, !stale && Number.isFinite(d.upload) ? formatRate(d.upload * 125000) : '等待有效采样')]),
                ...(pveData ? [E('div', {}, [E('small', {}, 'VirtIO 配置限速'), E('b', {}, (() => {
                    const mac = d.linkBase && d.linkBase.mac;
                    const vmLinks = Array.isArray(pveData.vm_links) ? pveData.vm_links : [];
                    const match = mac && vmLinks.find(p => p.mac === mac && p.rate_configured === true);
                    if (!match) return '未确认';
                    if (match.rate_mbps == null || Number(match.rate_mbps) === 0) return '未设置';
                    return Number.isFinite(Number(match.rate_mbps)) && Number(match.rate_mbps) > 0 ?
                        Number(match.rate_mbps).toFixed(1) + ' Mbps' : '未确认';
                })())])]
                : [E('div', {}, [E('small', {}, '物理链路协商'), E('b', {}, (() => {
                    const phy = d.physicalLink;
                    return phy && phy.carrier === '1' && Number.isFinite(phy.speed) && phy.speed > 0 ?
                        phy.speed + ' Mbps (' + phy.nic + ')' : '未确认';
                })())])])
            ])
        ]);
    });
    // PVE ports are an optional independent information source and never enter WAN totals.
    if (pveData && Array.isArray(pveData.ports)) for (const p of pveData.ports) {
        cards.push(E('section', { class: 'tgeek-net-card' }, [
            E('div', { class: 'tgeek-card-heading' }, [E('h4', {}, p.name + ' · PVE 宿主机'),
                E('small', {}, (p.carrier === true || p.carrier === 1 || p.carrier === '1') ? '已连接' : '未连接')]),
            E('div', { class: 'tgeek-net-grid' }, [
                E('div', {}, [E('small', {}, '协商速率'), E('b', {}, Number(p.speed) > 0 ? p.speed + ' Mbps' : '—')]),
                E('div', {}, [E('small', {}, '双工'), E('b', {}, p.duplex === 'full' ? '全双工' : p.duplex === 'half' ? '半双工' : '—')]),
                E('div', {}, [E('small', {}, '累计接收 RX'), E('b', {}, formatBytes(counterBytes(p.rx)))]),
                E('div', {}, [E('small', {}, '累计发送 TX'), E('b', {}, formatBytes(counterBytes(p.tx)))])
            ])
        ]));
    }
    return [header, rateHeader, aggregate, E('div', { class: 'tgeek-net-cards tgeek-net-count-' + (cards.length === 5 || cards.length === 6 ? 3 : Math.min(cards.length, 4)) }, cards)];
}

function devicePanel(output, state, stale) {
    const data = lanDevices(output, state, stale);
    const rows = data.rows;
    return E('section', { class: 'tgeek-box' }, [
        E('div', { class: 'tgeek-card-heading' }, [E('h3', {}, '局域网设备与 DHCP 租约'),
            E('small', {}, '在线 ' + data.online + ' 台 / 设备总数 ' + rows.length + ' 台')]),
        E('p', { class: 'tgeek-meta' }, '在线=近期 REACHABLE/PERMANENT 或有新流量；租约和 STALE 不代表在线。离线需 FAILED 证据，其余显示未确认。'),
        E('div', { class: 'tgeek-table-scroll' }, networkTable(['设备名称','IP 地址','MAC','状态','实时下载','实时上传','累计接收','累计发送'],
            rows.map(d => [d.name,d.ip,d.mac,d.status,d.down,d.up,d.totalRx,d.totalTx]))),
        !data.ready ? E('p', { class: 'tgeek-alert' }, '连接统计本轮不完整、超时或暂不可用；保留上次有效累计值，实时速率不显示虚假零值。') :
            E('p', { class: 'tgeek-meta' }, '累计量由 OpenWrt 端维护（本次系统运行期间）；短连接、硬件分载及交换机内部流量可能漏计。')
    ]);
}


function trafficGraph(samples) {

    if (samples.length < 2) return E('p', {}, '等待流量采样…');

    const values = samples.flatMap(sample => sample.rates || []);

    if (!values.length) return E('p', {}, '当前暂无速率数据。');

    const max = Math.max(1, ...values);

    const canvas = E('canvas', { width: 640, height: 120, style: 'width:100%;height:auto',

        'aria-label': '实时接收与发送流量趋势' });

    const ctx = canvas.getContext('2d');

    if (!ctx) return canvas;

    ctx.strokeStyle = '#a1a1aa';

    ctx.fillStyle = '#71717a';

    ctx.font = '12px sans-serif';

    for (const y of [15, 100]) {

        ctx.beginPath();

        ctx.moveTo(54, y);

        ctx.lineTo(628, y);

        ctx.stroke();

    }

    ctx.fillText(max.toFixed(1), 2, 19);

    ctx.fillText('0 Mbps', 2, 104);

    [getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() || getComputedStyle(document.body).color, '#db772c'].forEach((color, direction) => {

        ctx.strokeStyle = color;

        ctx.lineWidth = 2;

        ctx.beginPath();

        let connected = false;

        samples.forEach((sample, index) => {

            if (!sample.rates) {

                connected = false;

                return;

            }

            const x = 54 + 574 * index / (samples.length - 1);

            const y = 100 - 85 * sample.rates[direction] / max;

            if (connected) ctx.lineTo(x, y);

            else ctx.moveTo(x, y);

            connected = true;

        });

        ctx.stroke();

    });

    return canvas;

}



function networkDetails(output, network, history, flowState) {

    const { rows: devices, ready, elapsed } = lanDevices(output, flowState);

    const activeNames = new Set(network.interfaces.map(row => row[0]));

    for (const name of Object.keys(history)) {

        if (!activeNames.has(name)) delete history[name];

    }

    const graphs = network.interfaces.map(([name, , , , rx, tx]) => {

        const samples = history[name] || (history[name] = []);

        samples.push({ rates: rx === '—' || tx === '—' ? null : [Number(rx), Number(tx)] });

        if (samples.length > 12) samples.shift();

        return E('div', { class: 'tgeek-card' }, [

            E('h4', {}, name),

            E('p', {}, '接收 ' + rx + ' · 发送 ' + tx + ' Mbps'),

            trafficGraph(samples)

        ]);

    });

    return [

        ...(graphs.length ? [

            E('h4', {}, '实时流量趋势'),

            E('p', {}, '蓝色为接收，橙色为发送 · 最近 12 次采样'),

            E('div', { class: 'tgeek-cards' }, graphs)

        ] : []),

        E('details', { class: 'tgeek-box', 'data-tgeek-lan': '1',

            ...(document.querySelector('details[data-tgeek-lan][open]') ? { open: '' } : {})

        }, [

            E('summary', {}, '局域网设备 · 已发现 ' + devices.length + ' 台'),

            E('p', {}, '来自 LAN 邻居缓存、IPv4 ARP 和主 IPv4 网段的 DHCP 租约。发现记录可能包含离线设备。'),

            E('p', {}, !ready ? '逐设备速率未启用或当前不可用。' :

                elapsed <= 0 ? '等待下一次速率采样…' : '速率与累计量来自两次采样都存在的路由连接。短连接、分载或代理流量可能漏计。'),

            E('p', {}, '累计值从本次打开页面起统计，刷新页面会重置。经交换机直接转发的同网段流量不在此表统计。'),

            ...(devices.length ? [networkTable(['设备名', 'IP 地址', 'MAC 地址', '发现状态', '实时下载 Mbps', '实时上传 Mbps', '累计接收', '累计发送'], devices)] :

                [E('p', {}, '目前没有可用的 LAN 邻居或 DHCP 租约记录。')])

        ])

    ];

}



// Local physical OpenWrt CPU: each TGEEK_CPU row is a 350ms /proc/stat delta.
// Never synthesize per-core usage from package temperature or global usage.
function parseLocalCpu(output) {
    const result = { total: null, cores: [], memory: null, expected: null, logicalCount: 0, complete: false, missing: [] };
    const usages = new Map(), topology = new Map();
    for (const line of (output || '').split('\n')) {
        const f = line.split('\t');
        if (f[0] === 'TGEEK_CPU_COUNT' && f.length === 2 && /^\d+$/.test(f[1])) {
            const expected = Number(f[1]);
            if (expected >= 1 && expected <= 4096) result.expected = expected;
        } else if (f[0] === 'TGEEK_CPU_MISSING' && f.length === 2 && /^(?:all|\d+)$/.test(f[1])) {
            result.missing.push(f[1]);
        } else if (f[0] === 'TGEEK_CPU' && f.length === 3 && /^(?:all|\d+)$/.test(f[1])) {
            const value = Number(f[2]);
            if (!f[2].trim() || !Number.isFinite(value) || value < 0 || value > 100) continue;
            if (f[1] === 'all') result.total = value;
            else if (Number(f[1]) < 4096) usages.set(Number(f[1]), value);
        } else if (f[0] === 'TGEEK_CPU_TOPO' && f.length === 4 && f.slice(1).every(v => /^\d+$/.test(v))) {
            const id = Number(f[1]), pkg = Number(f[2]), core = Number(f[3]);
            if (id < 4096 && pkg < 256 && core < 4096) topology.set(id, { pkg, core });
        } else if (f[0] === 'TGEEK_MEM' && f.length === 2) {
            const memory = Number(f[1]);
            if (f[1].trim() && Number.isFinite(memory) && memory >= 0 && memory <= 100) result.memory = memory;
        }
    }
    // Group logical threads by kernel-reported physical package/core identity.
    // For missing topology show logical-CPU usage without claiming a physical core temperature.
    const grouped = new Map();
    const missingIds = result.missing.filter(id => /^\d+$/.test(id)).map(Number);
    for (const logical of [...new Set([...usages.keys(), ...missingIds])]) {
        const usage = usages.has(logical) ? usages.get(logical) : null;
        const t = topology.get(logical);
        const key = t ? t.pkg + ':' + t.core : 'logical:' + logical;
        if (!grouped.has(key)) grouped.set(key, { pkg: t ? t.pkg : null,
            id: t ? t.core : logical, logical: [], sum: 0, valid: 0 });
        const g = grouped.get(key);
        g.logical.push(logical);
        if (Number.isFinite(usage)) { g.sum += usage; g.valid++; }
    }
    result.logicalCount = usages.size;
    result.complete = result.expected !== null && result.logicalCount === result.expected && result.total !== null && result.missing.length === 0;
    result.cores = Array.from(grouped.values()).map(g => ({ ...g,
        usage: g.valid === g.logical.length ? g.sum / g.logical.length : null, logical: g.logical.sort((x,y) => x-y) }));
    result.cores.sort((a,b) => (a.pkg === null ? 999 : a.pkg) - (b.pkg === null ? 999 : b.pkg) || a.id-b.id);
    return result;
}

function localCpuPanel(output, stale, state, now) {
    const cpu = parseLocalCpu(output);
    const readings = parseSensors(output || '');
    const primary = cpuPrimary(readings);
    const formatPercent = n => Number.isFinite(n) ? n.toFixed(1) + '%' : '不可用';
    const formatReading = x => x && Number.isFinite(x.value) ? formatTemp(x.value) : '未提供';
    const tempCandidates = new Map();
    for (const sensor of readings.cores) {
        const match = /^Core (\d+)$/.exec(sensor.label);
        if (match) {
            const id = Number(match[1]);
            tempCandidates.set(id, [...(tempCandidates.get(id) || []), sensor]);
        }
    }
    const pkgIds = new Set(cpu.cores.map(c => c.pkg).filter(id => id !== null));
    const onePackage = pkgIds.size === 1;
    const nvme = readings.drives.find(x => x.label === 'Composite') || readings.drives[0];
    const metricItems = [
        ['CPU 温度', formatReading(primary)],
        ['CPU 使用率', formatPercent(cpu.total)],
        ['内存占用', formatPercent(cpu.memory)],
        ['硬盘与 NVMe', (parseDiskTemps(output)[0] ? parseDiskTemps(output)[0].value.toFixed(1) + ' °C' : formatReading(nvme))]
    ];
    if (!stale && primary) {
        const key = primary.chip + '|' + primary.label;
        if (state.series !== key) { state.samples = []; state.series = key; }
        state.samples.push({ time: now, value: primary.value });
        if (state.samples.length > 24) state.samples.shift();
    }
    const coreRows = cpu.cores.map(item => {
        // A Core N reading is a physical-core sensor, not necessarily logical cpuN.
        // Only bind when the host has one package and exactly one candidate per label.
        const candidates = tempCandidates.get(item.id) || [];
        const sensor = onePackage && item.pkg !== null && candidates.length === 1 ? candidates[0] : null;
        const title = item.pkg === null ? '逻辑 CPU ' + item.id :
            (onePackage ? 'Core ' + item.id : 'CPU ' + item.pkg + ' · Core ' + item.id);
        const subtitle = item.logical.length > 1 ? '（线程 ' + item.logical.join(',') + '）' : '';
        return E('div', { class: 'tgeek-pve-core' }, [
            E('strong', {}, title + subtitle),
            E('div', { class: 'tgeek-pve-track' }, E('div', {
                class: 'tgeek-pve-fill', style: 'width:' + (Number.isFinite(item.usage) ? item.usage.toFixed(2) : '0') + '%'
            })),
            E('b', {}, formatPercent(item.usage)),
            E('b', {}, formatReading(sensor))
        ]);
    });
    return E('section', { class: 'tgeek-box tgeek-local-cpu' }, [
        E('div', { class: 'tgeek-pve-heading' }, [
            E('h3', {}, 'CPU 核心与温度'),
            E('small', {}, 'OpenWrt 本机 · ' + (stale ? '采集暂不可用 / 已有数据可能过期' : '实时采样'))
        ]),
        E('div', { class: 'tgeek-pve-summary' }, metricItems.map(([label, value]) =>
            E('section', { class: 'tgeek-card' }, [E('small', {}, label), E('strong', {}, value)]))),
        ...(coreRows.length ? [E('div', { class: 'tgeek-pve-cores' }, coreRows)] :
            [E('p', { class: 'tgeek-meta' }, 'CPU 各核心使用率暂不可用；请检查 TGEEK_CPU 采集数据。')]),
        disksNode(output, readings),
        ...(state.samples.length ? [E('h4', {}, 'CPU 温度趋势'), chart(state.samples)] : []),
        E('p', { class: 'tgeek-meta' }, '核心使用率按实际 CPU 拓扑计算；多线程核心取线程平均使用率。' +
            '温度仅使用可靠匹配的 Core N 测点；未提供时不复制封装温度。')
    ]);
}

function pvePanel(output, state, now) {
    const line = (output || '').split('\n').find(row => row.startsWith('TGEEK_PVE\t'));
    let data = null;
    try { if (line) data = JSON.parse(line.slice('TGEEK_PVE\t'.length)); } catch (error) { /* invalid response */ }
    const valid = data && typeof data.host === 'string' &&
        (typeof data.sensors === 'string' || (data.temperatures && typeof data.temperatures === 'object'));
    if (!valid) {
        if (!state.lastHost) return [];
        return [E('section', { class: 'tgeek-box' }, [
            E('h3', {}, 'PVE 宿主机 · ' + state.lastHost),
            E('p', { class: 'tgeek-alert' }, 'PVE 数据暂不可用；未收到新的宿主机监控数据。')
        ])];
    }
    state.lastHost = data.host;
    // Old exporter: sensors text; new exporter: typed temperature fields.
    // Guest memory must always come from local TGEEK_MEM, never PVE host cpu.memory_percent.
    // Keep text fallback for rolling upgrades and older PVE deployments.
    const readings = parseSensors(typeof data.sensors === 'string' ? data.sensors : '');
    const typed = data.temperatures && typeof data.temperatures === 'object' ? data.temperatures : {};
    const safeTemp = n => typeof n === 'number' && Number.isFinite(n) && n >= -20 && n <= 130 ? n : null;
    const packageTemp = safeTemp(typed.package);
    const primary = packageTemp !== null ? { label: 'Package id 0', value: packageTemp } : cpuPrimary(readings);
    const cpu = data.cpu && typeof data.cpu === 'object' ? data.cpu : {};
    const values = Array.isArray(cpu.cores) ? cpu.cores.filter(c => c && Number.isInteger(c.id)) : [];
    const usage = x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100 ? x.toFixed(1) + '%' : '未提供';
    const temp = x => x && Number.isFinite(x.value) ? formatTemp(x.value) : '未提供';
    const temps = new Map();
    for (const item of readings.cores) {
        const match = /^Core (\d+)$/.exec(item.label);
        if (match && !temps.has(Number(match[1]))) temps.set(Number(match[1]), item);
    }
    if (typed.cores && typeof typed.cores === 'object') {
        for (const [key, val] of Object.entries(typed.cores)) {
            if (/^\d+$/.test(key) && safeTemp(val) !== null) temps.set(Number(key), {value: val, label: 'Core ' + key});
        }
    }
    const trendKey = data.host + ' · ' + (primary ? primary.label : '温度');
    if (state.series !== trendKey) { state.samples = []; state.series = trendKey; }
    // A valid host response contributes one point; never append fabricated zeroes.
    if (primary && Number.isFinite(primary.value)) {
        state.samples.push({ time: now, value: primary.value });
        if (state.samples.length > 24) state.samples.shift();
    }
    const nvmeTyped = safeTemp(typed.nvme);
    const nvme = nvmeTyped !== null ? { value: nvmeTyped, chip: 'NVMe' } :
        (readings.drives.find(x => x.label === 'Composite') || readings.drives[0]);
    const metrics = [
        ['CPU 温度', temp(primary)],
        ['CPU 使用率', usage(cpu.usage)],
        ['内存占用（OpenWrt）', usage(parseLocalCpu(output).memory)],
        ['硬盘与 NVMe 温度', nvme ? nvme.chip + ' · ' + temp(nvme) : '未提供']
    ];
    const cards = E('div', { class: 'tgeek-pve-summary' }, metrics.map(([label, value]) =>
        E('section', { class: 'tgeek-card' }, [E('small', {}, label), E('strong', {}, value)])));
    const hostPackages = new Set(values.map(item => item.package).filter(id => Number.isInteger(id)));
    const oneHostPackage = hostPackages.size === 1;
    // The legacy exporter has valid labelled Core N sensors but no cpu.cores.
    // Show those cores immediately, with usage as unavailable, until PVE is upgraded.
    const displayCores = values.length ? values : [...temps.keys()].sort((a,b) => a-b).map(id =>
        ({ id, package: 0, logical: [], usage: null, legacy: true }));
    const coreRows = displayCores.map(item => {
        const percent = typeof item.usage === 'number' && Number.isFinite(item.usage) ?
            Math.max(0, Math.min(100, item.usage)) : null;
        const canMatch = item.legacy || (oneHostPackage && Number.isInteger(item.package));
        const sensor = canMatch ? temps.get(item.id) : null;
        const coreName = item.legacy || oneHostPackage ? 'Core ' + item.id :
            'CPU ' + item.package + ' · Core ' + item.id;
        return E('div', { class: 'tgeek-pve-core' }, [
            E('strong', {}, coreName + (Array.isArray(item.logical) && item.logical.length > 1 ?
                '（线程 ' + item.logical.join(',') + '）' : '')),
            E('div', { class: 'tgeek-pve-track' }, E('div', {
                class: 'tgeek-pve-fill', style: 'width:' + (percent === null ? 0 : percent) + '%'
            })),
            E('b', {}, usage(percent)),
            E('b', {}, temp(sensor))
        ]);
    });
    return [
        E('section', { class: 'tgeek-box tgeek-host-cpu' }, [
            E('div', { class: 'tgeek-pve-heading' },
                [E('h3', {}, 'CPU 核心与温度'), E('small', {}, 'PVE 宿主机 · ' + data.host)]),
            cards,
            ...(coreRows.length ? [E('div', { class: 'tgeek-pve-cores' }, coreRows)] :
                [E('p', {}, 'PVE 未返回可识别的 CPU 核心或核心温度数据。')]),
            ...(state.samples.length ? [E('h4', {}, 'CPU 温度趋势'), chart(state.samples)] : []),
            E('p', { class: 'tgeek-pve-footer' }, 'PVE 系统运行时间 ' + (
                Number.isFinite(data.time) ? Math.floor(data.time / 86400) + '天 ' +
                Math.floor(data.time % 86400 / 3600) + '小时 ' +
                Math.floor(data.time % 3600 / 60) + '分钟' : '—')),
            ...(!values.length && coreRows.length ? [E('p', {}, '正在使用旧版 PVE exporter：已显示真实核心温度；升级 PVE 采集服务后显示核心使用率。')] : []),
            E('p', { class: 'tgeek-meta' }, 'CPU 使用率与温度来自 PVE 宿主机；内存占用来自当前 OpenWrt 虚拟机 /proc/meminfo。')
        ])
    ];
}

return baseclass.extend({

    title: '钛极科技 · 系统监控总览',

    samples: [],

    series: '',

    pveTrend: { series: '', samples: [] },

    localCpuTrend: { series: '', samples: [] },

    localCpuNode: null,

    localCpuPoll: null,

    pveCpuPoll: null,

    pveCpuNode: null,

    pveCpuBusy: false,

    localCpuLast: '',

    localCpuLastAt: 0,

    localCpuBusy: false,

    counters: {},

    trafficHistory: {},

    flowState: { epoch: null, time: null, counters: new Map(), totals: new Map() },



    load() {
        return fs.exec(readSensors, []).then(result => {
            const output = result.code === 0 ? (result.stdout || '') : '';
            if (!output.includes('TGEEK_TIME\t') || !output.includes('TGEEK_IF\t'))
                return { output: this.lastGoodOutput || '', stale: true };
            this.lastGoodOutput = output;
            return { output, stale: false };
        }).catch(() => ({ output: this.lastGoodOutput || '', stale: true }));
    },



    render(result) {
        const stale = !!(result && result.stale);
        const output = result && typeof result === 'object' ? result.output : (result || '');
        const network = networkSample(output || '', this.counters);
        if (!stale && network.interfaces.length) this.counters = network.counters;

        const now = Date.now();

        // Poll only the CPU section: do not reset WAN counters, LAN devices, or trends.
        // Prevent duplicate poll callbacks if LuCI renders this include again.
        // Initial full snapshot or latest successfully sampled CPU snapshot.
        // A LuCI re-render must not reset the core list back to empty values.
        const fullCpuValid = !stale && parseLocalCpu(output).complete;
        if (fullCpuValid) {
            this.localCpuLast = output;
            this.localCpuLastAt = now;
        }
        // A PVE VM has two independent CPU sources: OpenWrt guest and PVE host.
        // Only the PVE host is displayed when a valid exporter payload is available;
        // the guest CPU collector must not generate a second temperature block.
        const pveNodes = pvePanel(stale ? null : output, this.pveTrend, now);
        const usePveCpu = pveNodes.length > 0;
        this.pveCpuNode = usePveCpu ? pveNodes[0] : null;
        if (!usePveCpu && this.pveCpuPoll) {
            poll.remove(this.pveCpuPoll);
            this.pveCpuPoll = null;
        }
        const initialCpu = this.localCpuLast || output;
        const localCpuNode = usePveCpu ? null : localCpuPanel(initialCpu, !fullCpuValid, this.localCpuTrend, now);
        this.localCpuNode = localCpuNode;
        if (usePveCpu && this.localCpuPoll) {
            poll.remove(this.localCpuPoll);
            this.localCpuPoll = null;
        }
        // Poll PVE CPU through a small exporter-only request. No full LAN/conntrack
        // scan, and no background collection after this LuCI view is detached.
        if (usePveCpu && !this.pveCpuPoll) {
            this.pveCpuPoll = () => {
                if (!this.pveCpuNode || !this.pveCpuNode.isConnected) {
                    poll.remove(this.pveCpuPoll);
                    this.pveCpuPoll = null;
                    return Promise.resolve();
                }
                if (document.visibilityState === 'hidden' || this.pveCpuBusy)
                    return Promise.resolve();
                this.pveCpuBusy = true;
                return fs.exec(readPve, []).then(response => {
                    const latest = response && response.code === 0 ? (response.stdout || '') : '';
                    const line = latest.split('\n').find(row => row.startsWith('TGEEK_PVE\t'));
                    if (!line) return;
                    let data;
                    try { data = JSON.parse(line.slice('TGEEK_PVE\t'.length)); }
                    catch (e) { return; }
                    if (!data || typeof data.host !== 'string') return;
                    const updated = pvePanel(latest, this.pveTrend, Date.now());
                    if (updated.length && this.pveCpuNode && this.pveCpuNode.isConnected) {
                        this.pveCpuNode.replaceWith(updated[0]);
                        this.pveCpuNode = updated[0];
                    }
                }).catch(() => { /* preserve the last successful PVE snapshot */ })
                  .finally(() => { this.pveCpuBusy = false; });
            };
            poll.add(this.pveCpuPoll, 15);
        }
        if (!usePveCpu && !this.localCpuPoll) {
            this.localCpuPoll = () => {
                // Browser-only polling. Detach from LuCI poll immediately on route change.
                if (!this.localCpuNode || !this.localCpuNode.isConnected) {
                    poll.remove(this.localCpuPoll);
                    this.localCpuPoll = null;
                    return Promise.resolve();
                }
                if (document.visibilityState === 'hidden' || this.localCpuBusy) return Promise.resolve();
                this.localCpuBusy = true;
                return fs.exec(readCpu, []).then(response => {
                    const latest = response && response.code === 0 ? (response.stdout || '') : '';
                    const parsed = parseLocalCpu(latest);
                    // Only accept coherent CPU frames; a transient zero-byte/partial
                    // response must not destroy the last valid list or trend.
                    const valid = parsed.complete;
                    if (valid) {
                        this.localCpuLast = latest;
                        this.localCpuLastAt = Date.now();
                    }
                    const next = localCpuPanel(this.localCpuLast || latest, !valid,
                        this.localCpuTrend, Date.now());
                    if (this.localCpuNode && this.localCpuNode.isConnected) {
                        this.localCpuNode.replaceWith(next);
                        this.localCpuNode = next;
                    }
                }).catch(() => {
                    if (this.localCpuNode && this.localCpuNode.isConnected) {
                        const next = localCpuPanel(this.localCpuLast || '', true,
                            this.localCpuTrend, Date.now());
                        this.localCpuNode.replaceWith(next);
                        this.localCpuNode = next;
                    }
                }).finally(() => { this.localCpuBusy = false; });
            };
            poll.add(this.localCpuPoll, 15);
        }

        return E('div', { class: 'tgeek-panel' }, [

            E('style', {}, [

                '.tgeek-panel .tgeek-meta{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:16px}',

                '.tgeek-panel .tgeek-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px}',

                '.tgeek-panel .tgeek-card,.tgeek-panel .tgeek-box{border:1px solid rgba(128,128,128,.35);border-radius:8px;padding:14px;min-width:0}',

                '.tgeek-panel .tgeek-box{margin-top:14px}',

                '.tgeek-panel .tgeek-card h3{margin:0 0 8px}',

                '.tgeek-panel .tgeek-reading{display:flex;flex-direction:column;gap:3px;overflow-wrap:anywhere}',

                '.tgeek-panel .tgeek-reading strong{font-size:1.65em;font-variant-numeric:tabular-nums}',

                '.tgeek-panel .tgeek-reading + .tgeek-reading{margin-top:10px}',

                '.tgeek-panel .tgeek-alert{color:#d04731;font-weight:bold}',

                '.tgeek-panel summary{cursor:pointer;font-weight:600}',

                '.tgeek-panel details[open] summary{margin-bottom:12px}',

                '.tgeek-panel .tgeek-disk-temperatures{border-top:1px solid rgba(128,128,128,.23);margin-top:15px;padding-top:8px}',
                '.tgeek-panel .tgeek-disk-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:6px 0;border-bottom:1px solid rgba(128,128,128,.15);overflow-wrap:anywhere}',
                '.tgeek-panel .tgeek-disk-row strong{white-space:nowrap;font-variant-numeric:tabular-nums}',
                '.tgeek-panel .tgeek-pve-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px}',
                '.tgeek-panel .tgeek-pve-summary .tgeek-card{display:flex;flex-direction:column;gap:8px}',
                '.tgeek-panel .tgeek-pve-summary strong{font-size:1.8em;color:inherit;overflow-wrap:anywhere}',
                '.tgeek-panel .tgeek-pve-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}',
                '.tgeek-panel .tgeek-pve-cores{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,410px),1fr));gap:16px;margin:18px 0}',
                '.tgeek-panel .tgeek-pve-core{display:grid;grid-template-columns:85px minmax(55px,1fr) 65px 90px;align-items:center;gap:10px}',
                '.tgeek-panel .tgeek-pve-track{height:12px;border-radius:6px;background:rgba(128,128,128,.2);overflow:hidden}',
                '.tgeek-panel .tgeek-pve-fill{height:100%;background:var(--primary-color,var(--primary,currentColor));border-radius:6px}',
                '.tgeek-panel .tgeek-pve-core b{text-align:right}',
                '.tgeek-panel .tgeek-pve-footer{text-align:center;font-weight:600}',
                '.tgeek-panel .tgeek-traffic-top,.tgeek-panel .tgeek-card-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}',
                '.tgeek-panel .tgeek-traffic-rates{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:20px 0}',
                '.tgeek-panel .tgeek-traffic-rates>div{display:flex;flex-direction:column;gap:8px}',
                '.tgeek-panel .tgeek-traffic-rates strong{font-size:clamp(22px,3vw,38px);color:inherit}',
                '.tgeek-panel .tgeek-net-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:stretch}',
                '.tgeek-panel .tgeek-net-count-1{grid-template-columns:minmax(0,1fr)}',
                '.tgeek-panel .tgeek-net-count-2{grid-template-columns:repeat(2,minmax(0,1fr))}',
                '.tgeek-panel .tgeek-net-count-3{grid-template-columns:repeat(3,minmax(0,1fr))}',
                '.tgeek-panel .tgeek-net-count-4{grid-template-columns:repeat(4,minmax(0,1fr))}',
                '@media (max-width: 1450px){.tgeek-panel .tgeek-net-cards:not(.tgeek-net-count-1){grid-template-columns:repeat(2,minmax(0,1fr))}}',
                '@media (max-width: 740px){.tgeek-panel .tgeek-net-cards{grid-template-columns:minmax(0,1fr)!important}}',
                '.tgeek-panel .tgeek-net-card{background:rgba(128,128,128,.06);border:1px solid rgba(128,128,128,.25);padding:15px;border-radius:12px;min-width:0;height:100%;box-sizing:border-box}',
                '.tgeek-panel .tgeek-net-card h4{margin:0;font-size:1.1em}',
                '.tgeek-panel .tgeek-net-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:14px}',
                '.tgeek-panel .tgeek-net-grid>div{display:flex;flex-direction:column;gap:4px;overflow-wrap:anywhere}',
                '.tgeek-panel .tgeek-net-grid small,.tgeek-panel .tgeek-net-card small{color:inherit;opacity:.7}',
                '.tgeek-panel .tgeek-table-scroll{overflow-x:auto}',
                '.tgeek-panel footer{margin-top:18px}',
                '.tgeek-panel .tgeek-unified-footer{border-top:1px solid rgba(128,128,128,.25);padding:18px 10px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;font-size:12px;opacity:.85}',
                '.tgeek-panel .tgeek-unified-footer strong{font-size:14px}'

            ].join('\n')),

            ...(usePveCpu ? pveNodes : [localCpuNode]),

            E('section', { class: 'tgeek-box' }, [
                ...(stale ? [E('p', { class: 'tgeek-alert' }, '采集暂不可用；速率暂停，累计值为最近一次有效数据。')] : []),
                ...networkCards(network, stale, (() => {
                    const line = (output || '').split('\n').find(x => x.startsWith('TGEEK_PVE\t'));
                    try { return line ? JSON.parse(line.slice(10)) : null; } catch (e) { return null; }
                })())
            ]),
            devicePanel(output || '', this.flowState, stale),
            overview.render(),
            E('footer', { class: 'tgeek-unified-footer' }, [
                E('strong', {}, '钛极科技 · TGEEK'),
                E('span', {}, '智生活 高效率'),
                E('div', {}, [
                    E('a', { href: 'https://www.tgeektech.com', target: '_blank', rel: 'noopener noreferrer' }, 'www.tgeektech.com'),
                    ' · ',
                    E('a', { href: 'mailto:support@tgeektech.com' }, 'support@tgeektech.com')
                ])
            ])

        ]);

    }

});

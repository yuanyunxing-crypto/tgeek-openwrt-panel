'use strict';

'require baseclass';

'require fs';

'require poll';
'require tgeek.overview as overview';
'require tgeek.mosdns-summary as mosdnsSummary';



const readSensors = '/usr/libexec/tgeek-panel-snapshot';
const readRates = '/usr/libexec/tgeek-panel-rates';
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



// SVG paths scale, HTML axis labels stay readable at every card width.
function chart(samples) {
    const valid = samples.filter(p => Number.isFinite(p.value) && Number.isFinite(p.time));
    if (!valid.length) return E('small', {}, '等待有效温度采样…');
    const ns = (tag, attrs, children) => {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        Object.entries(attrs || {}).forEach(([k,v]) => node.setAttribute(k, String(v)));
        (children || []).forEach(child => node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child));
        return node;
    };
    const values = valid.map(p => p.value), low = Math.floor(Math.min(...values)) - 2;
    const high = Math.ceil(Math.max(...values)) + 2;
    const start = valid[0].time, end = valid[valid.length - 1].time;
    const x = p => end === start ? 500 : 12 + 976 * (p.time - start) / (end - start);
    const y = p => 102 - 94 * (p.value - low) / (high - low);
    const drawing = ns('svg', {viewBox:'0 0 1000 110', preserveAspectRatio:'none',
        role:'img', 'aria-label':'CPU 实际温度趋势，最近最多 24 次有效采样'});
    [8,55,102].forEach(py => drawing.appendChild(ns('line', {x1:0,x2:1000,y1:py,y2:py,
        stroke:'#dce3ed','stroke-dasharray':'4 5','vector-effect':'non-scaling-stroke'})));
    let segment = [];
    const stroke = () => {
        if (segment.length) drawing.appendChild(ns('polyline', {points:segment.join(' '),fill:'none',
            stroke:'#5b9bea','stroke-width':1.8,'vector-effect':'non-scaling-stroke','stroke-linejoin':'round'}));
        segment = [];
    };
    for (const p of samples) {
        if (!Number.isFinite(p.value) || !Number.isFinite(p.time)) {stroke(); continue;}
        segment.push(x(p)+','+y(p));
    }
    stroke();
    valid.forEach(p => drawing.appendChild(ns('circle', {cx:x(p),cy:y(p),r:2.5,fill:'#5b9bea'},
        [ns('title', {}, [new Date(p.time).toLocaleTimeString()+' · '+p.value.toFixed(1)+'°C'])])));
    return E('div', {class:'tgeek-cpu-trend'}, [
        E('div', {class:'tgeek-cpu-trend-meta'}, [E('span', {}, '● CPU 温度'),
            E('small', {}, '最近 '+valid.length+' 次有效采样 · °C')]),
        E('div', {class:'tgeek-cpu-trend-plot'}, [
            E('div', {class:'tgeek-cpu-trend-axis'}, [
                E('span', {}, high.toFixed(1)+'°'), E('span', {}, ((low+high)/2).toFixed(1)+'°'), E('span', {}, low.toFixed(1)+'°')]),
            E('div',{class:'tgeek-cpu-trend-viewport'},[drawing])]),
        E('div', {class:'tgeek-cpu-trend-time'}, [E('span', {}, new Date(start).toLocaleTimeString()),
            E('span', {}, new Date(end).toLocaleTimeString())])
    ]);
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
    const backendRates = new Map(output.split('\n').filter(line => line.startsWith('TGEEK_IF_RATE\t')).map(line => {
        const [, name, down, upload] = line.split('\t');
        return [name, [Number(down), Number(upload)]];
    }).filter(entry => Number.isFinite(entry[1][0]) && Number.isFinite(entry[1][1])));
    const backendTotals = new Map(output.split('\n').filter(line => line.startsWith('TGEEK_IF_TOTAL\t')).map(line => {
        const [, name, rx, tx] = line.split('\t');
        return [name, [counterBytes(rx), counterBytes(tx)]];
    }).filter(entry => entry[1][0] !== null && entry[1][1] !== null));

    const ports = [];

    const counters = {};

    const wanDevices = new Map();
    const details = [];
    const portDetails = [];
    const interfaceInfo = new Map();
    const linkBase = new Map();
    const physicalLinks = new Map();
    const bridgeLinks = new Map();
    for (const line of output.split('\n')) {
        const f = line.split('\t');
        if (f[0] === 'TGEEK_LINK_BASE' && f.length >= 5)
            linkBase.set(f[1], { underlay: f[2], root: f[3], mac: (f[4] || '').toLowerCase() });
        if (f[0] === 'TGEEK_LINK' && f.length >= 7)
            physicalLinks.set(f[1], { nic: f[2], carrier: f[3], speed: Number(f[4]), duplex: f[5], mac: (f[6] || '').toLowerCase() });
        if (f[0] === 'TGEEK_BRIDGE_MEMBER' && f.length >= 8) {
            const members = bridgeLinks.get(f[1]) || [];
            members.push({ bridge:f[2], name:f[3], carrier:f[4], speed:Number(f[5]),
                duplex:f[6], operstate:f[7] });
            bridgeLinks.set(f[1], members);
        }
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
            const pseudo = new Set(['lo', 'loopback', 'docker', 'docker0']);
            if ([name, device, l3].some(value => pseudo.has(String(value || '').toLowerCase())))
                continue;

            const rawReceived = counterBytes(rx);
            const rawSent = counterBytes(tx);
            const totals = backendTotals.get(name);
            const received = totals ? totals[0] : rawReceived;
            const sent = totals ? totals[1] : rawSent;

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

            if (backendRates.has(name)) [down, upload] = backendRates.get(name).map(value => value.toFixed(2));

            details.push({ name, device, l3, up, age: Number(age), index, rx: received, tx: sent,
                down: down === '—' ? null : Number(down), upload: upload === '—' ? null : Number(upload),
                isWan: wanNames.has(name) || (!wanNames.size && /^wan\d*$/.test(name)),
                ...interfaceInfo.get(name), linkBase: linkBase.get(name) || null,
                physicalLink: physicalLinks.get(device) || null,
                bridgeLinks: bridgeLinks.get(name) || [] });
            interfaces.push([name.toUpperCase(), device ? device + (members ? '（' + members + '）' : '') : '—',

                l3 || '—', up === 'true' ? '已启用' : '未启用', down, upload, formatBytes(received), formatBytes(sent)]);

        }

    }

    const wanTotals = wanDevices.size ? [...wanDevices.values()].reduce(

        ([rx, tx], [received, sent]) => [rx + received, tx + sent], [0n, 0n]) : null;

    return { interfaces, ports, counters, wanTotals, details, portDetails };

}

function mergeFastSample(base, fast) {
    const groups = [
        ['TGEEK_TIME\t', 'TGEEK_IF\t', 'TGEEK_IF_INFO\t', 'TGEEK_IF_RATE\t', 'TGEEK_IF_TOTAL\t'],
        ['TGEEK_BRIDGE_'],
        ['TGEEK_WIFI_'],
        ['TGEEK_TEMP\t'],
        ['TGEEK_CPU\t', 'TGEEK_CPU_COUNT\t', 'TGEEK_CPU_MISSING\t', 'TGEEK_CPU_TOPO\t',
            'TGEEK_CPU_UNAVAILABLE', 'TGEEK_CPU_SAMPLE\t', 'TGEEK_CPU_CACHE\t', 'TGEEK_MEM\t', 'TGEEK_MEM_UNAVAILABLE'],
        ['TGEEK_DEVICE_SAMPLE\t', 'TGEEK_DEVICE_STATUS\t', 'TGEEK_DEVICE_BYTES\t', 'TGEEK_DEVICE_RATE\t', 'TGEEK_DEVICE_UNAVAILABLE']
    ];
    const baseLines = String(base || '').split('\n');
    const fastLines = String(fast || '').split('\n').filter(Boolean);
    const replace = groups.filter(group => fastLines.some(line => group.some(prefix => line.startsWith(prefix))))
        .flat();
    return baseLines.filter(line => !replace.some(prefix => line.startsWith(prefix)))
        .concat(fastLines).join('\n');
}

function mergeCpuSample(base, fast) {
    const replace = ['TGEEK_CPU\t', 'TGEEK_CPU_COUNT\t', 'TGEEK_CPU_MISSING\t',
        'TGEEK_CPU_TOPO\t', 'TGEEK_CPU_UNAVAILABLE', 'TGEEK_CPU_SAMPLE\t', 'TGEEK_CPU_CACHE\t',
        'TGEEK_MEM\t', 'TGEEK_MEM_UNAVAILABLE'];
    return String(base || '').split('\n').filter(line => !replace.some(prefix => line.startsWith(prefix)))
        .concat(String(fast || '').split('\n').filter(line => line.startsWith('TGEEK_CPU') || line.startsWith('TGEEK_MEM')))
        .join('\n');
}

function snapshotStatusText(result) {
    if (!result || !result.sampledAt)
        return '首次全量采集进行中；当前显示可用的快速接口数据';
    const time = new Date(result.sampledAt * 1000).toLocaleString('zh-CN', {hour12:false});
    return '全量数据采样：' + time + ' · ' + (result.error ? '更新失败，保留上次有效数据' : result.stale ? '已过期，后台更新中' : '缓存有效');
}
function snapshotStatus(result) {
    return E('small', {class:'tgeek-meta tgeek-snapshot-status'}, snapshotStatusText(result));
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
    const counters = new Map(state.counters || []);
    const counterSources = new Map(state.counterSources || []);
    const status = output.match(/^TGEEK_DEVICE_STATUS\t(complete|partial)\t(\d+)$/m);
    const rateCache = output.match(/^TGEEK_RATE_CACHE\t\d+\t(-?\d+)$/m);
    const fastCacheFresh = !rateCache || Number(rateCache[1]) <= 12;
    const wifiSample = fastCacheFresh ? output.match(/^TGEEK_WIFI_SAMPLE\t(\d+(?:\.\d+)?)$/m) : null;
    const runtime = output.match(/^TGEEK_RATE_NOW\t(\d+(?:\.\d+)?)$/m);
    const conntrackReady = !!sample && !!status && status[1] === 'complete' && !output.includes('TGEEK_DEVICE_UNAVAILABLE');
    const hasDeviceRate = output.includes('TGEEK_DEVICE_RATE\t');
    if (!conntrackReady && !wifiSample && !hasDeviceRate)
        return { ready: false, elapsed: 0, rates, counters: state.counters, counterSources: state.counterSources || new Map(), sources: new Map() };
    const epoch = sample ? sample[1] : null, time = sample ? Number(sample[2]) : null;
    const elapsed = conntrackReady && state.epoch === epoch && state.time !== null ? time - state.time : 0;
    const sources = new Map();
    const sampleNow = wifiSample ? Number(wifiSample[1]) : runtime ? Number(runtime[1]) : (sample ? Number(sample[2]) : null);
    const oldRates = state.deviceRates || new Map();
    const oldSources = state.deviceRateSources || new Map();
    const rateTimes = new Map(state.deviceRateTimes || []);
    const keepRecentConntrack = () => {
        if (!Number.isFinite(sampleNow)) return;
        for (const [mac, rate] of oldRates) {
            if (rates.has(mac)) continue;
            const measuredAt = rateTimes.get(mac);
            const age = Number.isFinite(measuredAt) ? sampleNow - measuredAt : Infinity;
            if (age >= 0 && age <= 12) {
                rates.set(mac, rate);
                sources.set(mac, 'conntrack估算 · 最近样本 ' + Math.round(age) + ' 秒前');
            }
        }
    };
    if (conntrackReady) {
        if (elapsed <= 0) keepRecentConntrack();
        for (const line of output.split('\n')) {
            if (!line.startsWith('TGEEK_DEVICE_BYTES\t')) continue;
            const [, mac, received, sent] = line.split('\t');
            const rx = counterBytes(received), tx = counterBytes(sent);
            if (rx === null || tx === null) continue;
            counters.set(mac, [rx, tx]);
            counterSources.set(mac, 'conntrack累计估算');
            const old = state.counters.get(mac);
            if (elapsed > 0 && elapsed <= 12 && old && rx >= old[0] && tx >= old[1]) {
                rates.set(mac, [Number(rx - old[0]) / elapsed, Number(tx - old[1]) / elapsed]);
                sources.set(mac, 'conntrack估算 · ' + Math.round(elapsed) + ' 秒平均');
                rateTimes.set(mac, time);
            }
        }
        if (elapsed > 0) keepRecentConntrack();
        state.deviceRates = new Map(rates);
        state.deviceRateSources = new Map(sources);
        state.deviceRateTimes = rateTimes;
        state.epoch = epoch;
        state.time = time;
        state.counters = counters;
        state.counterSources = counterSources;
    } else {
        keepRecentConntrack();
    }
    for (const line of output.split('\n')) {
        if (!line.startsWith('TGEEK_DEVICE_RATE\t')) continue;
        const [, mac, rxText, txText, sampleText] = line.split('\t');
        const rx = Number(rxText), tx = Number(txText), measuredAt = Number(sampleText);
        if (!mac || !Number.isFinite(rx) || !Number.isFinite(tx) || rx < 0 || tx < 0) continue;
        const age = Number.isFinite(sampleNow) ? Math.max(0, sampleNow - measuredAt) : 0;
        if (age > 10) continue;
        rates.set(mac, [rx, tx]);
        sources.set(mac, 'conntrack估算 · 后台样本 ' + Math.round(age) + ' 秒前');
        rateTimes.set(mac, measuredAt);
    }
    if (conntrackReady) {
        state.deviceRates = new Map(rates);
        state.deviceRateSources = new Map(sources);
        state.deviceRateTimes = rateTimes;
    }

    if (wifiSample) {
        const sampleTime = Number(wifiSample[1]);
        const old = state.wifi || { counters:new Map(), times:new Map(), rates:new Map() };
        const counters = new Map(old.counters || []);
        const times = new Map(old.times || []);
        const recentRates = new Map(old.rates || []);
        const present = new Set();
        for (const line of output.split('\n')) if (line.startsWith('TGEEK_WIFI_BYTES\t')) {
            const [, mac, rxText, txText] = line.split('\t');
            const rx = counterBytes(rxText), tx = counterBytes(txText);
            if (!mac || rx === null || tx === null) continue;
            present.add(mac);
            const previous = counters.get(mac);
            const previousTime = times.get(mac);
            const dt = Number.isFinite(previousTime) ? sampleTime - previousTime : 0;
            if (previous && dt > 0 && dt <= 15 && rx >= previous[0] && tx >= previous[1]) {
                const rate = [Number(rx - previous[0]) / dt, Number(tx - previous[1]) / dt];
                recentRates.set(mac, { rate, time:sampleTime });
                rates.set(mac, rate);
                sources.set(mac, 'hostapd AP 终端计数');
            } else if (previous && (rx < previous[0] || tx < previous[1])) {
                // AP restarted its station counters: establish a new baseline without a spike.
                recentRates.delete(mac);
            }
            counters.set(mac, [rx, tx]);
            times.set(mac, sampleTime);
        }
        for (const [mac, recent] of recentRates) {
            const age = sampleTime - recent.time;
            if (!present.has(mac) && age >= 0 && age <= 12 && !rates.has(mac)) {
                rates.set(mac, recent.rate);
                sources.set(mac, 'hostapd AP 终端计数 · 最近样本 ' + Math.round(age) + ' 秒前');
            } else if (age > 12 || age < 0) {
                recentRates.delete(mac);
            }
        }
        state.wifi = { time:sampleTime, counters, times, rates:recentRates };
    }
    for (const line of output.split('\n')) {
        if (!line.startsWith('TGEEK_WIFI_RATE\t')) continue;
        const [, mac, rx, tx] = line.split('\t');
        if (!mac || !Number.isFinite(Number(rx)) || !Number.isFinite(Number(tx))) continue;
        rates.set(mac, [Number(rx), Number(tx)]);
        sources.set(mac, 'hostapd AP 终端计数');
    }
    const displayCounters = new Map(conntrackReady ? counters : state.counters);
    for (const line of output.split('\n')) {
        if (!line.startsWith('TGEEK_WIFI_TOTAL\t')) continue;
        const [, mac, rx, tx] = line.split('\t');
        const received = counterBytes(rx), sent = counterBytes(tx);
        if (mac && received !== null && sent !== null) displayCounters.set(mac, [received, sent]);
    }
    const displaySources = new Map(counterSources);
    for (const line of output.split('\n')) {
        if (!line.startsWith('TGEEK_WIFI_TOTAL\t')) continue;
        const [, mac, rx, tx] = line.split('\t');
        const received = counterBytes(rx), sent = counterBytes(tx);
        if (mac && received !== null && sent !== null) {
            displayCounters.set(mac, [received, sent]);
            displaySources.set(mac, 'hostapd AP累计计数');
        }
    }
    state.counterSources = displaySources;
    return { ready: true, elapsed, rates, counters: displayCounters, counterSources: displaySources, sources };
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
    for (const line of output.split('\n')) {
        if (!line.startsWith('TGEEK_WIFI_ASSOC\t')) continue;
        const [, key, address, hostname] = line.split('\t');
        if (!/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/.test(key || '')) continue;
        const d = devices.get(key) || { mac:key, ips:new Set(), evidence:false, failed:false };
        d.wireless = true;
        d.evidence = true;
        if (address && /^[0-9a-fA-F:.]+$/.test(address)) d.ips.add(address);
        if (hostname) names.set(key, hostname.slice(0,64));
        devices.set(key,d);
    }
    const { ready, elapsed, rates, counters, counterSources = new Map(), sources = new Map() } = stale ?
        { ready: false, elapsed: 0, rates: new Map(), counters: flowState.counters, counterSources:flowState.counterSources || new Map(), sources:new Map() } :
        deviceRates(output, flowState);
    const ranked = [...devices.values()].map(device => {
        const delta = rates.get(device.mac);
        const recentTraffic = delta && delta[0] + delta[1] > 0;
        const status = stale ? '数据过期' :
            device.evidence || recentTraffic ? '在线' : device.failed ? '离线' : '未确认';
        const source = sources.get(device.mac) || '';
        const speed = delta && (source.startsWith('hostapd AP 终端计数') || source.startsWith('conntrack估算')) ?
            delta.map(x => formatRate(x)) : ready && elapsed > 0 && elapsed <= 30 && delta ?
            delta.map(x => formatRate(Number(x) / elapsed)) : ['—', '—'];
        const total = counters.get(device.mac) || flowState.counters.get(device.mac);
        return { name: names.get(device.mac) || '—', ip: [...device.ips].filter(x => x.indexOf(':') < 0).concat([...device.ips].filter(x => x.indexOf(':') >= 0)).join(', '),
            mac: device.mac, status, down: speed[0], up: speed[1], totalRx: total ? formatBytes(total[0]) : '—',
            totalTx: total ? formatBytes(total[1]) : '—', totalSource:total?counterSources.get(device.mac)||'累计计数':'', speedSource:source, activity: delta ? delta[0] + delta[1] : 0 };
    });
    ranked.sort((a,b) => a.activity === b.activity ? a.mac.localeCompare(b.mac) : (a.activity > b.activity ? -1 : 1));
    return { rows: ranked, ready, elapsed, online: ranked.filter(d => d.status === '在线').length };
}

function formatUptime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '未提供';
    const n = Math.floor(seconds);
    return Math.floor(n / 86400) + ' 天 ' + Math.floor(n % 86400 / 3600) + ' 小时 ' +
        Math.floor(n % 3600 / 60) + ' 分 ' + (n % 60) + ' 秒';
}

function formatRate(bytesPerSecond) {
    if (!Number.isFinite(bytesPerSecond) || bytesPerSecond < 0) return '—';
    const units = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
    let n = bytesPerSecond, i = 0;
    while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
    return n.toFixed(i ? 2 : 0) + ' ' + units[i];
}

function physicalLinkText(d) {
    const phy = d.physicalLink;
    if (phy && phy.carrier === '1' && Number.isFinite(phy.speed) && phy.speed > 0)
        return phy.speed + ' Mbps (' + phy.nic + ')';
    const members = Array.isArray(d.bridgeLinks) ? d.bridgeLinks : [];
    if (!members.length) return '未确认';
    const connected = member => member.carrier === '1' || (!member.carrier &&
        member.operstate === 'up');
    const disconnected = member => member.carrier === '0' ||
        ['down','lowerlayerdown','notpresent'].includes(member.operstate);
    const shown = members.map(member => {
        if (disconnected(member)) return member.name + ' 未连接';
        if (!connected(member)) return member.name + ' 状态待确认';
        const speed = Number.isFinite(member.speed) && member.speed > 0 ?
            (member.speed >= 1000 ? (member.speed / 1000).toFixed(member.speed % 1000 ? 1 : 0) + ' Gbps' :
                member.speed + ' Mbps') : '协商速率未提供';
        const duplex = member.duplex === 'full' ? ' · 全双工' :
            member.duplex === 'half' ? ' · 半双工' : '';
        return member.name + ' ' + speed + duplex;
    });
    const active = members.filter(connected).length;
    return members[0].bridge + ' · ' + shown.join('；') +
        ' · 网桥成员 ' + active + '/' + members.length + ' 已连接';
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
        E('small', {}, 'WAN ' + unique.size + ' 条 · 自动发现')
    ]);
    const rateHeader = E('div', { class: 'tgeek-traffic-rates' }, [
        E('div', {}, [E('small', {}, '↓ 下载'), E('strong', {class:'tgeek-wan-aggregate-down'}, down === null ? '—' : formatRate(down))]),
        E('div', {}, [E('small', {}, '↑ 上传'), E('strong', {class:'tgeek-wan-aggregate-up'}, up === null ? '—' : formatRate(up))])
    ]);
    const aggregate = E('p', { class: 'tgeek-meta tgeek-wan-total' }, network.wanTotals ?
        'WAN 合计下载 ' + formatBytes(network.wanTotals[0]) + ' · 合计上传 ' + formatBytes(network.wanTotals[1]) :
        'WAN 流量暂不可用');
    const cards = network.details.filter(d => !d.isWan || (d.l3 && unique.get(d.l3) === d)).map(d => {
        const role = d.isWan ? 'WAN' : 'LAN';
        const online = d.up === 'true';
        const duration = online && Number.isFinite(d.age) && d.age >= 0 ?
            Math.floor(d.age / 86400) + '天 ' + Math.floor(d.age % 86400 / 3600) + '小时 ' +
            Math.floor(d.age % 3600 / 60) + '分钟' : '—';
        return E('section', { class: 'tgeek-net-card', 'data-ifname': d.name }, [
            E('div', { class: 'tgeek-card-heading' }, [E('h4', {}, role + ' · ' + (d.l3 || d.name)),
                E('small', {}, online ? '已连接' : '未连接')]),
            E('div',{class:'tgeek-net-mini'},[
                E('b',{class:'tgeek-down tgeek-if-down'},'↓ '+(!stale&&Number.isFinite(d.down)?formatRate(d.down*125000):'—')),
                E('b',{class:'tgeek-up tgeek-if-up'},'↑ '+(!stale&&Number.isFinite(d.upload)?formatRate(d.upload*125000):'—'))]),
            E('small',{class:'tgeek-net-subline'},(d.ipv4||d.l3||d.name)+' · '+duration),
            compactFold('net-'+d.name,'接口详情 · 累计 / 链路',[
            E('div', { class: 'tgeek-net-grid' }, [
                                E('div', {}, [E('small', {}, '累计接收'), E('b', {class:'tgeek-if-total-rx'}, formatBytes(d.rx))]),
                E('div', {}, [E('small', {}, '累计发送'), E('b', {class:'tgeek-if-total-tx'}, formatBytes(d.tx))]),
                ...(pveData ? [E('div', {}, [E('small', {}, 'VirtIO 配置限速'), E('b', {}, (() => {
                    const mac = d.linkBase && d.linkBase.mac;
                    const vmLinks = Array.isArray(pveData.vm_links) ? pveData.vm_links : [];
                    const match = mac && vmLinks.find(p => p.mac === mac && p.rate_configured === true);
                    if (!match) return '未确认';
                    if (match.rate_mbps == null || Number(match.rate_mbps) === 0) return '未设置';
                    return Number.isFinite(Number(match.rate_mbps)) && Number(match.rate_mbps) > 0 ?
                        Number(match.rate_mbps).toFixed(1) + ' Mbps' : '未确认';
                })())])]
                : [E('div', {}, [E('small', {}, '物理链路协商'), E('b', {class:'tgeek-link-value'}, physicalLinkText(d))])])
            ])])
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
    // One WAN already has an interface card. Aggregate only independent WANs.
    return [header, ...(unique.size > 1 ? [rateHeader, aggregate] : []), ...(unique.size === 0 ? [E('p', {class:'tgeek-meta'}, '未发现可读的 WAN 接口')] : []), E('div', { class: 'tgeek-net-cards tgeek-net-count-' + (cards.length === 5 || cards.length === 6 ? 3 : Math.min(cards.length, 4)) }, cards)];
}

// Presentation-only folds retain their state across the existing poll renders.
function compactMetric(label,value,key) {
    const match=/^(\d+(?:\.\d+)?)%$/.exec(value);
    return E('section',{class:'tgeek-card','data-cpu-metric':key||''},[
        E('small',{},label),E('strong',{class:'tgeek-metric-value'},value),
        ...(match?[E('progress',{class:'tgeek-metric-progress',max:100,value:Math.min(100,Number(match[1])),'aria-label':label},[])]:[])
    ]);
}
function compactFold(key, title, content) {
    const prior=document.querySelector('details[data-tgeek-fold="'+key+'"]');
    const defaultOpen=['cpu-local-cores','cpu-pve-cores','cpu-local-trend','cpu-pve-trend'].includes(key)||key.startsWith('net-');
    const open=prior?prior.open:defaultOpen;
    return E('details',{class:'tgeek-compact-fold','data-tgeek-fold':key,...(open?{open:''}:{})},[
        E('summary',{},title),...content]);
}
function devicePanel(output, state, stale) {
    const data=lanDevices(output,state,stale),rows=data.rows;
    // Preserve visible device order while samples update; append newly discovered devices.
    const previousList=document.querySelector('.tgeek-lan-list');
    const previousKeys=previousList && previousList.querySelectorAll ? Array.from(previousList.querySelectorAll('details[data-tgeek-fold]')).map(n=>n.getAttribute('data-tgeek-fold').slice(4)) : [];
    const positions=new Map(previousKeys.map((key,index)=>[key,index]));
    const top=rows.slice().sort((a,b)=>(positions.has(a.mac)?positions.get(a.mac):Infinity)-(positions.has(b.mac)?positions.get(b.mac):Infinity));
    return E('section',{class:'tgeek-box tgeek-lan-compact'},[
        E('div',{class:'tgeek-card-heading'},[E('h3',{},'局域网设备'),
            E('small',{},'在线 '+data.online+' / 已发现 '+rows.length+' · 活跃优先')]),
        ...(top.length?[E('div',{class:'tgeek-lan-list'},top.map(d=>compactFold('lan-'+d.mac,
            E('span',{class:'tgeek-lan-row','data-mac':d.mac},[
                E('span',{class:'tgeek-lan-name'},[E('strong',{},d.name==='—'?(d.ip.split(',')[0]||d.mac):d.name),
                    ...(d.name!=='—'&&d.name!==(d.ip.split(',')[0]||d.mac)?[E('small',{},d.ip.split(',')[0]||d.mac)]:[])]),
                E('span',{class:'tgeek-status '+(d.status==='在线'?'is-up':d.status==='离线'?'is-down':'')},d.status),
                E('span',{class:'tgeek-lan-volume'},[E('b',{class:'tgeek-down'},'↓ '+d.down),E('small',{},d.speedSource || '暂无设备级速率数据')]),
                E('span',{class:'tgeek-lan-volume'},[E('b',{class:'tgeek-up'},'↑ '+d.up),E('small',{},d.speedSource || '暂无设备级速率数据')])
            ]),[
                E('div',{class:'tgeek-lan-detail'},[
                    E('small',{'data-field':'address'},'地址：'+d.ip),E('small',{'data-field':'mac'},'MAC：'+d.mac),
                    E('small',{'data-field':'total-rx'},'累计接收：'+d.totalRx+(d.totalSource?' · '+d.totalSource:'')),
                    E('small',{'data-field':'total-tx'},'累计发送：'+d.totalTx+(d.totalSource?' · '+d.totalSource:''))])
            ])))]:[E('small',{},'当前没有可用的设备发现记录。')]),
        compactFold('lan-scope','在线判断与统计说明',[
            E('small',{},'在线需近期 REACHABLE/PERMANENT 或新流量；租约/STALE 不代表在线，离线需 FAILED 证据。'),
            E('small',{},'累计为本次系统运行期间观测值；短连接、分载或交换机内部传输可能漏计。')]),
        ...(!data.ready?[E('small',{class:'tgeek-alert'},'暂无设备级速率数据；接口速率不代表单台终端速率。')]:[])
    ]);
}


function rateSnapshotStale(output, error) {
    const cache = (output || '').match(/^TGEEK_RATE_CACHE\t(\d+)\t(-?\d+)$/m);
    return !!error || !cache || Number(cache[1]) <= 0 ||
        Number(cache[2]) < 0 || Number(cache[2]) > 12;
}

function updateNetworkRateAlert(root, stale) {
    if (!root) return;
    const alerts = root.querySelectorAll('.tgeek-rate-warning');
    if (!stale) {
        alerts.forEach(node => node.remove());
        return;
    }
    if (alerts.length) return;
    const controls = root.querySelector('.tgeek-rate-controls');
    if (!controls || !controls.parentNode) return;
    const alert = E('p', { class: 'tgeek-alert tgeek-rate-warning' },
        '采集暂不可用；速率暂停，累计值为最近一次有效数据。');
    controls.parentNode.insertBefore(alert, controls.nextSibling);
}

function updateNetworkPanel(root, network, stale) {
    const wan = network.details.filter(item => item.isWan && item.up === 'true');
    const down = wan.length && wan.every(item => item.down !== null) ?
        wan.reduce((sum,item) => sum + item.down, 0) * 125000 : null;
    const up = wan.length && wan.every(item => item.upload !== null) ?
        wan.reduce((sum,item) => sum + item.upload, 0) * 125000 : null;
    const total = root.querySelector('.tgeek-wan-total');
    if (total) total.textContent = network.wanTotals ?
        'WAN 合计下载 ' + formatBytes(network.wanTotals[0]) + ' · 合计上传 ' + formatBytes(network.wanTotals[1]) :
        'WAN 流量暂不可用';
    const aggregateDown = root.querySelector('.tgeek-wan-aggregate-down');
    const aggregateUp = root.querySelector('.tgeek-wan-aggregate-up');
    if (aggregateDown) aggregateDown.textContent = down === null ? '—' : formatRate(down);
    if (aggregateUp) aggregateUp.textContent = up === null ? '—' : formatRate(up);
    const cards = Array.from(root.querySelectorAll('.tgeek-net-card[data-ifname]'));
    const byName = new Map(cards.map(card => [card.getAttribute('data-ifname'), card]));
    for (const d of network.details) {
        const card = byName.get(d.name);
        if (!card) continue;
        const headingStatus = card.querySelector('.tgeek-card-heading small');
        if (headingStatus) headingStatus.textContent = d.up === 'true' ? '已连接' : '未连接';
        const subline = card.querySelector('.tgeek-net-subline');
        if (subline) {
            const duration = d.up === 'true' && Number.isFinite(d.age) && d.age >= 0 ?
                Math.floor(d.age / 86400) + '天 ' + Math.floor(d.age % 86400 / 3600) + '小时 ' + Math.floor(d.age % 3600 / 60) + '分钟' : '—';
            subline.textContent = (d.ipv4 || d.l3 || d.name) + ' · ' + duration;
        }
        const down = card.querySelector('.tgeek-if-down');
        const up = card.querySelector('.tgeek-if-up');
        const rx = card.querySelector('.tgeek-if-total-rx');
        const tx = card.querySelector('.tgeek-if-total-tx');
        const link = card.querySelector('.tgeek-link-value');
        if (link) link.textContent = physicalLinkText(d);
        if (down) down.textContent = '↓ ' + (!stale && Number.isFinite(d.down) ? formatRate(d.down * 125000) : '—');
        if (up) up.textContent = '↑ ' + (!stale && Number.isFinite(d.upload) ? formatRate(d.upload * 125000) : '—');
        if (rx) rx.textContent = formatBytes(d.rx);
        if (tx) tx.textContent = formatBytes(d.tx);
    }
}
function updateLanDevicePanel(root, output, state, stale) {
    const panel = root.querySelector('.tgeek-lan-compact');
    if (!panel) return false;
    const data = lanDevices(output, state, stale);
    const current = Array.from(panel.querySelectorAll('.tgeek-lan-row[data-mac]'));
    if (current.length !== data.rows.length) return false;
    const byMac = new Map(current.map(row => [row.getAttribute('data-mac'), row]));
    if (data.rows.some(device => !byMac.has(device.mac))) return false;
    const heading = panel.querySelector('.tgeek-card-heading small');
    if (heading) heading.textContent = '在线 ' + data.online + ' / 已发现 ' + data.rows.length + ' · 活跃优先';
    for (const d of data.rows) {
        const row = byMac.get(d.mac);
        const status = row.querySelector('.tgeek-status');
        if (status) {
            status.className = 'tgeek-status ' + (d.status === '在线' ? 'is-up' : d.status === '离线' ? 'is-down' : '');
            status.textContent = d.status;
        }
        const volumes = row.querySelectorAll('.tgeek-lan-volume');
        if (volumes[0]) {
            const b = volumes[0].querySelector('b'), small = volumes[0].querySelector('small');
            if (b) b.textContent = '↓ ' + d.down;
            if (small) small.textContent = d.speedSource || '暂无设备级速率数据';
        }
        if (volumes[1]) {
            const b = volumes[1].querySelector('b'), small = volumes[1].querySelector('small');
            if (b) b.textContent = '↑ ' + d.up;
            if (small) small.textContent = d.speedSource || '暂无设备级速率数据';
        }
        const details = row.closest('details');
        const address = details && details.querySelector('[data-field="address"]');
        const mac = details && details.querySelector('[data-field="mac"]');
        const totalRx = details && details.querySelector('[data-field="total-rx"]');
        const totalTx = details && details.querySelector('[data-field="total-tx"]');
        if (address) address.textContent = '地址：' + d.ip;
        if (mac) mac.textContent = 'MAC：' + d.mac;
        if (totalRx) totalRx.textContent = '累计接收：' + d.totalRx + (d.totalSource ? ' · ' + d.totalSource : '');
        if (totalTx) totalTx.textContent = '累计发送：' + d.totalTx + (d.totalSource ? ' · ' + d.totalSource : '');
    }
    return true;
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



// Local physical OpenWrt CPU: each TGEEK_CPU row is a stable 1-second /proc/stat delta.
// Never synthesize per-core usage from package temperature or global usage.
function nicPanel(hardware, network, stale) {
    const nics=hardware && Array.isArray(hardware.nics)?hardware.nics:[];
    if(!nics.length)return null;
    return E('section',{class:'tgeek-box tgeek-nic-hardware'},[
        E('h4',{},'网卡硬件 · 当前链路'),
        E('div',{class:'tgeek-nic-list'},nics.map(n=>{
            const port=network.portDetails.find(p=>p.name===n.name);
            const connected=port && port.carrier==='1';
            const speed=!stale && connected && Number(port.speed)>0?port.speed+' Mbps':'—';
            const duplex=port && port.duplex==='full'?'全双工':port && port.duplex==='half'?'半双工':'双工未提供';
            return E('div',{class:'tgeek-nic-row'},[
                E('div',{},[E('strong',{},n.name+' · '+(n.virtual?'虚拟网卡':'设备网卡')),E('small',{},[n.driver||'驱动未提供',n.mac||'',n.vendor&&n.device?'PCI '+n.vendor+':'+n.device:''].filter(Boolean).join(' · '))]),
                E('div',{},[E('strong',{},speed),E('small',{},stale?'上次采样 / 链路待确认':(port?(connected?'已连接':'未连接')+' · '+duplex:'链路未提供'))])
            ]);
        })),E('small',{},'显示当前链路协商速率，非测速结果；实时传输速度见网络流量。虚拟网卡不代表宿主机物理网卡。')
    ]);
}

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

function localCpuPanel(output, stale, state, now, temperatureFresh = true, coreMemory = null) {
    const cpu = parseLocalCpu(output);
    const cpuCache = String(output || '').match(/^TGEEK_CPU_CACHE\t[^\t]+\t(-?[0-9.]+)/m);
    const cpuSampleAge = cpuCache ? Math.max(0, Number(cpuCache[1])) : null;
    const cpuSampleFresh = cpuSampleAge === null || cpuSampleAge <= 12;
    const readings = parseSensors(output || '');
    const primary = cpuPrimary(readings);
    const hasCpuSnapshot = !!cpuCache;
    const formatPercent = n => Number.isFinite(n) ? n.toFixed(1) + '%' : (hasCpuSnapshot ? '不可用' : '等待后台采样');
    const formatReading = x => x && Number.isFinite(x.value) ? formatTemp(x.value) : (hasCpuSnapshot ? '未提供' : '等待后台采样');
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
    const rememberMetric = (key, value, valid, ttl) => {
        if (!(coreMemory instanceof Map)) return value;
        const cacheKey = 'metric:' + key, previous = coreMemory.get(cacheKey);
        if (valid) {
            coreMemory.set(cacheKey, { value, time:now });
            return value;
        }
        return previous && now - previous.time <= ttl ? previous.value : value;
    };
    const metricItems = [
        ['CPU 温度', rememberMetric('temperature', formatReading(primary), !!primary && temperatureFresh, 60000), 'temperature'],
        ['CPU 使用率', rememberMetric('usage', formatPercent(cpu.total), Number.isFinite(cpu.total) && cpuSampleFresh, 15000), 'usage'],
        ['内存占用', rememberMetric('memory', formatPercent(cpu.memory), Number.isFinite(cpu.memory) && cpuSampleFresh, 15000), 'memory']
    ];
    if (!stale && temperatureFresh && primary) {
        const key = primary.chip + '|' + primary.label;
        if (state.series !== key) { state.samples = []; state.series = key; }
        state.samples.push({ time: now, value: primary.value });
        if (state.samples.length > 24) state.samples.shift();
    }
    const coreRows = cpu.cores.map(item => {
        const coreKey = item.pkg === null ? 'logical:' + item.id : item.pkg + ':' + item.id;
        let usage = item.usage;
        if (coreMemory instanceof Map) {
            const previous = coreMemory.get(coreKey);
            if (Number.isFinite(usage) && cpuSampleFresh) coreMemory.set(coreKey, { value:usage, time:now });
            else if (previous && now - previous.time <= 15000) usage = previous.value;
        }
        // A Core N reading is a physical-core sensor, not necessarily logical cpuN.
        // Only bind when the host has one package and exactly one candidate per label.
        const candidates = tempCandidates.get(item.id) || [];
        const sensor = onePackage && item.pkg !== null && candidates.length === 1 ? candidates[0] : null;
        const tempKey = 'temperature:' + coreKey;
        let coreTemperature = formatReading(sensor);
        if (coreMemory instanceof Map) {
            const previous = coreMemory.get(tempKey);
            if (coreTemperature !== '未提供' && temperatureFresh) coreMemory.set(tempKey, { value:coreTemperature, time:now });
            else if (previous && now - previous.time <= 60000) coreTemperature = previous.value;
        }
        const title = item.pkg === null ? '逻辑 CPU ' + item.id :
            (onePackage ? 'Core ' + item.id : 'CPU ' + item.pkg + ' · Core ' + item.id);
        const subtitle = item.logical.length > 1 ? '（线程 ' + item.logical.join(',') + '）' : '';
        return E('div', { class: 'tgeek-pve-core', 'data-cpu-key':coreKey }, [
            E('strong', {}, title + subtitle),
            E('div', { class: 'tgeek-pve-track' }, E('div', {
                class: 'tgeek-pve-fill', style: 'width:' + (Number.isFinite(usage) ? usage.toFixed(2) : '0') + '%'
            })),
            E('b', {'data-field':'usage'}, formatPercent(usage)),
            E('b', {'data-field':'temperature'}, coreTemperature)
        ]);
    });
    return E('section', { class: 'tgeek-box tgeek-local-cpu' }, [
        E('div', { class: 'tgeek-pve-heading' }, [
            E('h3', {}, '硬件状态'),
            E('small', {}, 'OpenWrt 本机 · ' +
                (hasCpuSnapshot ? '后台 CPU/内存快照' : (stale ? '显示上次有效值，等待后台快照' : '等待后台首个快照')) +
                (hasCpuSnapshot && temperatureFresh ? ' · 温度样本已更新' : ' · 温度随后台快照更新'))
        ]),
        E('div', { class: 'tgeek-pve-summary tgeek-local-cpu-metrics' }, metricItems.map(([label, value, key]) =>
            compactMetric(label,value,key))),
        compactFold('cpu-local-cores','核心详情 · '+coreRows.length+' 个测点',[
            E('div', { class: 'tgeek-pve-cores', 'data-cpu-cores':'1' }, coreRows.length ? coreRows :
                [E('p', { class: 'tgeek-meta' }, hasCpuSnapshot ? 'CPU 核心数据不可用；请检查后台采样状态。' : '等待后台 CPU 首个快照…')])
        ]),
        compactFold('cpu-local-trend','CPU 温度趋势',[chart(state.samples)]),
        compactFold('cpu-local-scope','测点与来源说明',[E('small',{},'核心按实际拓扑与线程均值统计，温度仅使用可靠匹配测点；不复制封装温度填充核心。')])
    ]);
}

function updateLocalCpuPanel(root, output, state, now, temperatureFresh, coreMemory) {
    const current = root.querySelector('.tgeek-local-cpu');
    if (!current) return false;
    const next = localCpuPanel(output, false, state, now, temperatureFresh, coreMemory);
    const nextMetrics = next.querySelectorAll('[data-cpu-metric]');
    for (const metric of nextMetrics) {
        const key = metric.getAttribute('data-cpu-metric');
        const target = current.querySelector('[data-cpu-metric="' + key + '"]');
        const value = metric.querySelector('.tgeek-metric-value');
        const targetValue = target && target.querySelector('.tgeek-metric-value');
        if (!targetValue || !value) continue;
        const text = value.textContent;
        if (text !== '不可用' && text !== '未提供') targetValue.textContent = text;
        const progress = target.querySelector('.tgeek-metric-progress');
        const nextProgress = metric.querySelector('.tgeek-metric-progress');
        if (progress && nextProgress && text !== '不可用') progress.value = Number(nextProgress.value);
    }
    const oldCoreBox = current.querySelector('[data-cpu-cores]');
    const nextCoreBox = next.querySelector('[data-cpu-cores]');
    const oldKeys = oldCoreBox ? Array.from(oldCoreBox.querySelectorAll('.tgeek-pve-core[data-cpu-key]')).map(row => row.getAttribute('data-cpu-key')) : [];
    const nextKeys = nextCoreBox ? Array.from(nextCoreBox.querySelectorAll('.tgeek-pve-core[data-cpu-key]')).map(row => row.getAttribute('data-cpu-key')) : [];
    if (oldCoreBox && nextCoreBox && (oldKeys.length !== nextKeys.length || oldKeys.some((key,index) => key !== nextKeys[index])))
        oldCoreBox.replaceChildren(...Array.from(nextCoreBox.childNodes));
    const oldCoreSummary = current.querySelector('details[data-tgeek-fold="cpu-local-cores"] summary');
    const nextCoreSummary = next.querySelector('details[data-tgeek-fold="cpu-local-cores"] summary');
    if (oldCoreSummary && nextCoreSummary) oldCoreSummary.textContent = nextCoreSummary.textContent;
    const oldRows = new Map(Array.from(current.querySelectorAll('.tgeek-pve-core[data-cpu-key]'))
        .map(row => [row.getAttribute('data-cpu-key'), row]));
    for (const row of next.querySelectorAll('.tgeek-pve-core[data-cpu-key]')) {
        const target = oldRows.get(row.getAttribute('data-cpu-key'));
        if (!target) continue;
        const usage = row.querySelector('[data-field="usage"]');
        const targetUsage = target.querySelector('[data-field="usage"]');
        if (usage && targetUsage) {
            targetUsage.textContent = usage.textContent;
            const fill = target.querySelector('.tgeek-pve-fill');
            const nextFill = row.querySelector('.tgeek-pve-fill');
            if (fill && nextFill) fill.style.width = nextFill.style.width;
        }
        if (temperatureFresh) {
            const temperature = row.querySelector('[data-field="temperature"]');
            const targetTemperature = target.querySelector('[data-field="temperature"]');
            if (temperature && targetTemperature) targetTemperature.textContent = temperature.textContent;
        }
    }
    const heading = current.querySelector('.tgeek-pve-heading small');
    const nextHeading = next.querySelector('.tgeek-pve-heading small');
    if (heading && nextHeading) {
        const cpu = parseLocalCpu(output);
        const cache = String(output || '').match(/^TGEEK_CPU_CACHE\t[^\t]+\t(-?[0-9.]+)/m);
        const age = cache ? Math.max(0, Number(cache[1])) : null;
        heading.textContent = nextHeading.textContent +
            (age !== null ? ' · CPU/内存/温度样本 ' + age.toFixed(0) + ' 秒前' : '') +
            (cpu.missing.length || cpu.total === null ? ' · 核心数据短时缺样，保留上次有效值' : '');
    }
    if (temperatureFresh) {
        const oldTrend = current.querySelector('details[data-tgeek-fold="cpu-local-trend"]');
        const newTrend = next.querySelector('details[data-tgeek-fold="cpu-local-trend"]');
        if (oldTrend && newTrend) {
            const oldChildren = Array.from(oldTrend.children).slice(1);
            for (const child of oldChildren) child.remove();
            for (const child of Array.from(newTrend.children).slice(1))
                oldTrend.appendChild(child.cloneNode(true));
        }
    }
    return true;
}

function pveSampleStatus(state, now) {
    const sampledAt = Number(state.lastSampleAt) || 0;
    if (!sampledAt) return '等待 PVE 直连接口首个有效样本';
    const age = Math.max(0, Math.floor((now - sampledAt) / 1000));
    const ageText = age < 60 ? age + ' 秒前' : Math.floor(age / 60) + ' 分钟前';
    return state.lastError ?
        'PVE 直连请求失败，保留上次有效数据 · 样本 ' + ageText :
        'PVE 直连接口 · 样本 ' + ageText;
}

function pvePanel(output, state, now) {
    const line = (output || '').split('\n').find(row => row.startsWith('TGEEK_PVE\t'));
    let data = null;
    try { if (line) data = JSON.parse(line.slice('TGEEK_PVE\t'.length)); } catch (error) { /* invalid response */ }
    const valid = data && typeof data.host === 'string' &&
        (typeof data.sensors === 'string' || (data.temperatures && typeof data.temperatures === 'object'));
    if (valid) {
        // Keep only the last successful response received directly from the PVE endpoint.
        // Router /tmp snapshots do not contain PVE metrics and must never erase this sample.
        state.lastOutput = JSON.stringify(data);
        state.lastSampleAt = now;
        state.lastError = false;
        state.lastHost = data.host;
    } else {
        if (!state.lastOutput) return [];
        try { data = JSON.parse(state.lastOutput); } catch (error) { return []; }
        if (!data || typeof data.host !== 'string') return [];
    }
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
    // Only a new response directly received from PVE contributes a trend point.
    if (valid && primary && Number.isFinite(primary.value)) {
        state.samples.push({ time: now, value: primary.value });
        if (state.samples.length > 24) state.samples.shift();
    }
    const nvmeTyped = safeTemp(typed.nvme);
    const nvme = nvmeTyped !== null ? { value: nvmeTyped, chip: 'NVMe' } :
        (readings.drives.find(x => x.label === 'Composite') || readings.drives[0]);
    const metrics = [
        ['CPU 温度', temp(primary)],
        ['CPU 使用率', usage(cpu.usage)],
        ['内存占用（OpenWrt）', usage(parseLocalCpu(output).memory)]
    ];
    const cards = E('div', { class: 'tgeek-pve-summary' }, metrics.map(([label, value]) =>
        compactMetric(label,value)));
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
                [E('h3', {}, '硬件状态'), E('small', {}, 'PVE 宿主机 · ' + data.host)]),
            E('p', { class: 'tgeek-pve-sample-status' }, pveSampleStatus(state, now)),
            cards,
            ...(coreRows.length ? [compactFold('cpu-pve-cores','核心详情 · '+coreRows.length+' 个测点',[E('div', { class: 'tgeek-pve-cores' }, coreRows)])] :
                [E('p', {}, 'PVE 未返回可识别的 CPU 核心或核心温度数据。')]),
            E('p', { class: 'tgeek-pve-footer' }, 'PVE 系统运行时间 ' + (
                Number.isFinite(data.time) ? Math.floor(data.time / 86400) + '天 ' +
                Math.floor(data.time % 86400 / 3600) + '小时 ' +
                Math.floor(data.time % 3600 / 60) + '分钟' : '—')),
            ...(!values.length && coreRows.length ? [E('p', {}, '正在使用旧版 PVE exporter：已显示真实核心温度；升级 PVE 采集服务后显示核心使用率。')] : []),
            compactFold('cpu-pve-trend','CPU 温度趋势',[chart(state.samples)]),
            compactFold('cpu-pve-scope','测点与来源说明',[E('small', {}, 'CPU 使用率与温度来自 PVE 宿主机；内存占用来自当前 OpenWrt 虚拟机 /proc/meminfo。')])
        ])
    ];
}

return baseclass.extend({

    title: '钛极科技 · 系统监控总览',

    diskDetails(result) {
        const output = result && result.output || '';
        const line = output.split('\n').find(x => x.startsWith('TGEEK_PVE\t'));
        let host;
        try { host = line ? JSON.parse(line.slice(10)) : null; } catch (_) { host = null; }
        const stale = !!(result && result.stale);
        if (host && typeof host.host === 'string') {
            const readings = parseSensors(host.sensors || '');
            const typed = host.temperatures && Number(host.temperatures.nvme);
            const disk = disksNode('', readings);
            if (!readings.drives.some(x => x.label === 'Composite') &&
                typeof (host.temperatures || {}).nvme === 'number' && Number.isFinite(typed) && typed > -50 && typed < 150) {
                return E('div', {}, [E('small', {}, 'PVE 宿主机温度 · ' + host.host + (stale ? ' · 上次有效数据' : '')),
                    E('div', {class:'tgeek-disk-row'}, [E('span', {}, 'NVMe（宿主机未提供设备映射）'), E('strong', {}, typed.toFixed(1) + '°C')])]);
            }
            return E('div', {}, [E('small', {}, 'PVE 宿主机温度 · ' + host.host + (stale ? ' · 上次有效数据' : '')), disk]);
        }
        return E('div', {}, [E('small', {}, 'OpenWrt 本机温度' + (stale ? ' · 上次有效数据' : '')), disksNode(output, parseSensors(output))]);
    },


    samples: [],

    series: '',

    pveTrend: { series: '', samples: [], lastOutput: '', lastSampleAt: 0, lastError: false },

    localCpuTrend: { series: '', samples: [] },

    localCpuNode: null,

    localCpuPoll: null,

    pveCpuPoll: null,

    pveCpuNode: null,

    pveCpuBusy: false,

    localCpuLast: '',

    localCpuLastAt: 0,

    localCpuLive: '',

    localCpuUsage: new Map(),

    lastTemperatureSampleKey: '',

    localCpuBusy: false,

    counters: {},

    trafficHistory: {},

    flowState: { epoch: null, time: null, counters: new Map(), totals: new Map() },



    load(force) {
        return fs.exec(readSensors, force ? ['--refresh'] : []).then(result => {
            let output = result.code === 0 ? (result.stdout || '') : '';
            const cache = output.match(/^TGEEK_CACHE\t(\d+)\t(fresh|stale|error|empty)\t(\d+)$/m);
            output = output.split('\n').filter(line => !line.startsWith('TGEEK_CACHE\t')).join('\n');
            if (!output.includes('TGEEK_TIME\t') || !output.includes('TGEEK_IF\t'))
                return { output: this.lastGoodOutput || '', stale: true, error: true };
            this.lastGoodOutput = output;
            const stale = !cache || cache[2] !== 'fresh';
            return { output, stale, age: cache ? Number(cache[1]) : null,
                sampledAt:cache ? Number(cache[3]) : null, error: !cache || cache[2] === 'empty' || cache[2] === 'error' };
        }).catch(() => ({ output: this.lastGoodOutput || '', stale: true, error: true }));
    },

    loadInitial() {
        // On each dashboard entry, trigger one fresh full snapshot in the background.
        // load(true) returns the last snapshot immediately; it does not block first paint.
        return Promise.all([
            this.load(true),
            fs.exec(readRates, []).catch(() => null)
        ]).then(([result, response]) => {
            if (!response || response.code !== 0 || !response.stdout) return result;
            this.rateOutput = response.stdout;
            this.fastRateOutput = response.stdout;
            const cache = response.stdout.match(/^TGEEK_RATE_CACHE\t(\d+)\t(-?\d+)$/m);
            this.rateSampledAt = cache && Number(cache[1]) > 0 ? Number(cache[1]) * 1000 : null;
            result.output = mergeFastSample(result.output || '', response.stdout);
            return result;
        });
    },

    applyFullSnapshot(result) {
        const root=this.rootNode;
        const sampledAt=Number(result&&result.sampledAt)||0;
        if(!root||!root.isConnected||!sampledAt||sampledAt<=(Number(this.dataSampledAt)||0)||result.stale)return false;
        this.lastGoodOutput=result.output||this.lastGoodOutput;
        this.dataSampledAt=sampledAt;
        this.dataStale=!!result.stale;
        this.dataError=!!result.error;
        const output=this.lastGoodOutput||'';
        const combined=mergeFastSample(output,this.fastRateOutput||'');
        const status=root.querySelector('.tgeek-snapshot-status');
        if(status)status.textContent=snapshotStatusText(result);
        const network=networkSample(combined,this.counters);
        if(network.interfaces.length){
            this.counters=network.counters;
            this.networkData=network;
            const live=root.querySelector('.tgeek-network-live');
            if(live)updateNetworkRateAlert(live, rateSnapshotStale(this.fastRateOutput || '', this.rateError));
            updateNetworkPanel(live,network,rateSnapshotStale(this.fastRateOutput || '', this.rateError));
        }
        // PVE metrics come only from the direct PVE endpoint poll. The router's
        // full snapshot intentionally has no PVE payload and must not replace that card.
        if(root.querySelector('.tgeek-local-cpu')){
            const cpuOutput=mergeCpuSample(combined,this.localCpuLive||'');
            updateLocalCpuPanel(root,cpuOutput,this.localCpuTrend,Date.now(),true,this.localCpuUsage);
        }
        const devices=combined.includes('TGEEK_DEVICE_SAMPLE\t')||combined.includes('TGEEK_WIFI_SAMPLE\t');
        if(devices&&!updateLanDevicePanel(root,combined,this.flowState,!!result.stale)){
            const lan=root.querySelector('.tgeek-lan-compact');
            if(lan){
                const priorList=lan.querySelector('.tgeek-lan-list');
                const scrollTop=priorList?priorList.scrollTop:0;
                lan.replaceWith(devicePanel(combined,this.flowState,!!result.stale));
                const nextList=root.querySelector('.tgeek-lan-list');
                if(nextList)nextList.scrollTop=scrollTop;
            }
        }
        return true;
    },

    refreshSnapshot() {
        if(this.snapshotRefreshBusy)return Promise.resolve();
        this.snapshotRefreshBusy=true;
        const previous=Number(this.dataSampledAt)||0;
        const started=Date.now();
        const status=this.rootNode&&this.rootNode.querySelector('.tgeek-snapshot-status');
        if(status)status.textContent='已请求全量采集；继续显示最近一次有效快照';
        return this.load(true).then(()=>new Promise(resolve=>{
            const check=()=>this.load().then(result=>{
                if(Number(result.sampledAt)>previous&&!result.stale){
                    this.applyFullSnapshot(result);
                    resolve();return;
                }
                if(Date.now()-started>=28000){
                    const current=this.rootNode&&this.rootNode.querySelector('.tgeek-snapshot-status');
                    if(current)current.textContent='全量采集仍未完成；保留上次有效快照，可查看采样时间与错误状态';
                    resolve();return;
                }
                setTimeout(check,1000);
            }).catch(()=>{
                if(Date.now()-started>=28000){
                    const current=this.rootNode&&this.rootNode.querySelector('.tgeek-snapshot-status');
                    if(current)current.textContent='刷新读取失败；保留上次有效快照';
                    resolve();
                }else setTimeout(check,1000);
            });
            check();
        })).finally(()=>{this.snapshotRefreshBusy=false;});
    },

    updateHardware(hardware) {
        this.hardwareData = hardware || {};
        const old = this.rootNode && this.rootNode.querySelector('.tgeek-nic-hardware');
        if (old && old.isConnected)
            old.replaceWith(nicPanel(this.hardwareData, this.networkData || {interfaces:[],wanTotals:{},portDetails:[]}, !!this.dataStale));
    },

    rateControls() {
        const cache = (this.rateOutput || '').match(/^TGEEK_RATE_CACHE\t(\d+)\t(-?\d+)$/m);
        const sampled = cache && Number(cache[1]) > 0 ? new Date(Number(cache[1]) * 1000).toLocaleTimeString('zh-CN', {hour12:false}) : null;
        const age = cache ? Number(cache[2]) : null;
        const message = this.rateError ? '后台快照读取失败；保留上次数据。' :
            sampled ? '接口/无线每 2 秒 · CPU/温度每 5 秒 · 设备流量估算每 5 秒（连接表较大时 10 秒） · 前端每 2 秒同步 · 样本 ' + sampled + ' · ' + (age <= 12 ? '数据新鲜' : '速率已清空') + ' · 累计最多 30 天，重启清零' :
            '等待后台接口、CPU 与温度快照…';
        return E('div', {class:'tgeek-rate-controls'}, [
            E('small', {class:'tgeek-rate-status'}, message)
        ]);
    },

    updateRateControls() {
        const controls = this.rootNode && this.rootNode.querySelector('.tgeek-rate-controls');
        const status = controls && controls.querySelector('.tgeek-rate-status');
        if (status) status.textContent = this.rateControls().textContent;
    },

    stopRateHeartbeat() {
        if (this.rateTimer) clearTimeout(this.rateTimer);
        this.rateTimer = null;
        if (this.rateVisibilityHandler)
            document.removeEventListener('visibilitychange', this.rateVisibilityHandler);
        this.rateVisibilityHandler = null;
    },

    startRateHeartbeat(root) {
        this.stopRateHeartbeat();
        let syncing = false;
        const schedule = () => {
            if (!root.isConnected) {
                this.stopRateHeartbeat();
                return;
            }
            if (document.hidden) return;
            if (this.rateTimer) clearTimeout(this.rateTimer);
            this.rateTimer = setTimeout(sync, 2000);
        };
        const sync = () => {
            this.rateTimer = null;
            if (!root.isConnected) {
                this.stopRateHeartbeat();
                return;
            }
            if (document.hidden || syncing) return;
            syncing = true;
            this.refreshRates().finally(() => {
                syncing = false;
                schedule();
            });
        };
        this.rateVisibilityHandler = () => {
            if (document.hidden) {
                if (this.rateTimer) clearTimeout(this.rateTimer);
                this.rateTimer = null;
            } else if (root.isConnected) {
                sync();
            }
        };
        document.addEventListener('visibilitychange', this.rateVisibilityHandler);
        this.rateTimer = setTimeout(sync, 0);
    },

    refreshRates() {
        if (this.rateBusy) return Promise.resolve();
        this.rateBusy = true;
        this.rateError = false;
        this.updateRateControls();
        return fs.exec(readRates, []).then(response => {
            if (!response || response.code !== 0 || !response.stdout)
                throw new Error('后台快照读取失败');
            this.rateOutput = response.stdout;
            this.fastRateOutput = response.stdout;
            const cache = response.stdout.match(/^TGEEK_RATE_CACHE\t(\d+)\t(-?\d+)$/m);
            this.rateSampledAt = cache && Number(cache[1]) > 0 ? Number(cache[1]) * 1000 : null;
            const rateStale = rateSnapshotStale(response.stdout, this.rateError);
            const root = this.rootNode;
            updateNetworkRateAlert(root && root.querySelector('.tgeek-network-live'), rateStale);
            const combined = mergeFastSample(this.lastGoodOutput || '', response.stdout);
            const hasInterfaces = response.stdout.includes('TGEEK_TIME\t') && response.stdout.includes('TGEEK_IF\t');
            if (hasInterfaces) {
                const sampled = networkSample(combined, this.counters);
                if (sampled.interfaces.length) {
                    this.counters = sampled.counters;
                    this.networkData = sampled;
                    this.rateOutput = combined;
                    const net = root && root.querySelector('.tgeek-network-live');
                    if (net) {
                        const status = net.querySelector('.tgeek-snapshot-status');
                        if (status) status.textContent = snapshotStatusText({
                            sampledAt:this.dataSampledAt, stale:this.dataStale, error:this.dataError
                        });
                        updateNetworkPanel(net, sampled, rateStale);
                    }
                }
            }
            const hasDeviceSnapshot = response.stdout.includes('TGEEK_DEVICE_SAMPLE\t') ||
                response.stdout.includes('TGEEK_WIFI_SAMPLE\t');
            if (root && hasDeviceSnapshot && !updateLanDevicePanel(root, combined, this.flowState, false)) {
                const lan = root.querySelector('.tgeek-lan-compact');
                if (lan) lan.replaceWith(devicePanel(combined, this.flowState, false));
            }
            const cpuSample = response.stdout.match(/^TGEEK_CPU_SAMPLE\t([^\t\n]+)/m);
            if (root && cpuSample && root.querySelector('.tgeek-local-cpu')) {
                this.localCpuLive = response.stdout.split('\n')
                    .filter(line => line.startsWith('TGEEK_CPU') || line.startsWith('TGEEK_MEM'))
                    .join('\n');
                const sampleKey = 'tmp:' + cpuSample[1];
                const temperatureFresh = sampleKey !== this.lastTemperatureSampleKey;
                if (temperatureFresh) this.lastTemperatureSampleKey = sampleKey;
                const cpuOutput = mergeCpuSample(combined, this.localCpuLive);
                updateLocalCpuPanel(root, cpuOutput, this.localCpuTrend, Date.now(), temperatureFresh, this.localCpuUsage);
            }
            const uptimeNode = this.uptimeNode && this.uptimeNode.isConnected ? this.uptimeNode : root && root.querySelector('.tgeek-system-uptime');
            const nowLine = response.stdout.match(/^TGEEK_RATE_NOW\t(\d+(?:\.\d+)?)$/m);
            if (uptimeNode && nowLine) uptimeNode.textContent = formatUptime(Number(nowLine[1]));
        }).catch(() => {
            this.rateError = true;
            updateNetworkRateAlert(this.rootNode && this.rootNode.querySelector('.tgeek-network-live'), true);
        }).finally(() => {
            this.rateBusy = false;
            this.updateRateControls();
        });
    },

    renderExtras() {
        return [
            mosdnsSummary.render(),
            overview.render(),
            E('footer', { class: 'tgeek-unified-footer' }, [
                E('strong', {}, '钛极科技 · TGEEK'),
                ' · 智生活 高效率 · ',
                E('span', {}, [
                    E('a', { href: 'https://www.tgeektech.com', target: '_blank', rel: 'noopener noreferrer' }, 'www.tgeektech.com'),
                    ' · ',
                    E('a', { href: 'mailto:support@tgeektech.com' }, 'support@tgeektech.com')
                ])
            ])
        ];
    },
    render(result, hardware, hardwareOnly) {
        this.stopRateHeartbeat();
        if (this.localCpuPoll) { poll.remove(this.localCpuPoll); this.localCpuPoll = null; }
        if (this.devicePoll) { poll.remove(this.devicePoll); this.devicePoll = null; }
        this.hardwareData = hardware || {};
        const stale = !!(result && result.stale);
        const rateStale = rateSnapshotStale(this.rateOutput || this.fastRateOutput || '', this.rateError);
        this.dataStale = stale;
        this.dataSampledAt = result && result.sampledAt || null;
        this.dataError = !!(result && result.error);
        const output = result && typeof result === 'object' ? result.output : (result || '');
        const network = networkSample(output || '', this.counters);
        this.networkData = network;
        if (!stale && network.interfaces.length) this.counters = network.counters;

        const now = Date.now();

        // Poll only the CPU section: do not reset WAN counters, LAN devices, or trends.
        // Prevent duplicate poll callbacks if LuCI renders this include again.
        // Initial full snapshot or latest successfully sampled CPU snapshot.
        // A LuCI re-render must not reset the core list back to empty values.
        const fullCpuValid = !stale && parseLocalCpu(output).complete;
        const snapshotAt = Number(result && result.sampledAt) || 0;
        const temperatureFresh = snapshotAt > 0 && snapshotAt !== this.lastTemperatureSampleAt;
        if (temperatureFresh) this.lastTemperatureSampleAt = snapshotAt;
        if (snapshotAt > 0) this.lastTemperatureSampleKey = 'full:' + snapshotAt;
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
        const initialCpuBase = this.localCpuLast || output;
        const initialCpu = mergeCpuSample(initialCpuBase, this.localCpuLive || '');
        const localCpuNode = usePveCpu ? null : localCpuPanel(initialCpu, !fullCpuValid, this.localCpuTrend, now, temperatureFresh, this.localCpuUsage);
        this.localCpuNode = localCpuNode;
        if (usePveCpu && this.localCpuPoll) {
            poll.remove(this.localCpuPoll);
            this.localCpuPoll = null;
        }
        // Local CPU/temperature values are updated later from the atomic /tmp traffic snapshot;
        // no separate LuCI RPC or panel replacement is used for them.

        const root = E('div', { class: 'tgeek-panel' }, [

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
                '.tgeek-panel .tgeek-unified-footer strong{font-size:14px}',
                '.tgeek-panel .tgeek-overview-columns{display:grid;grid-template-columns:minmax(0,.84fr) minmax(0,1.16fr);gap:12px;align-items:stretch;margin-top:10px}.tgeek-panel .tgeek-overview-column{display:flex;flex-direction:column;gap:10px;min-width:0}.tgeek-panel .tgeek-overview-column>.tgeek-box{margin-top:0}.tgeek-panel .tgeek-overview-columns .tgeek-pve-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.tgeek-panel .tgeek-overview-columns .tgeek-pve-cores{grid-template-columns:minmax(0,1fr);gap:10px;margin:10px 0}.tgeek-panel .tgeek-overview-columns .tgeek-pve-core{grid-template-columns:90px minmax(35px,1fr) 50px 65px;gap:7px;font-size:12px}.tgeek-panel .tgeek-overview-columns .tgeek-net-cards{grid-template-columns:repeat(2,minmax(0,1fr))!important}.tgeek-panel .tgeek-overview-columns .tgeek-net-card:last-child:nth-child(odd){grid-column:1/-1}.tgeek-panel .tgeek-overview-columns .tgeek-net-count-1{grid-template-columns:minmax(0,1fr)!important}.tgeek-panel .tgeek-overview-columns .tgeek-lan-row{grid-template-columns:minmax(90px,1fr) 45px 78px 78px;gap:6px;font-size:11px}.tgeek-panel .tgeek-overview-columns .tgeek-disk-temperatures{margin-top:0;padding-top:0;border-top:0}.tgeek-panel .tgeek-overview-columns .tgeek-disk-temperatures h4{display:none}.tgeek-overview-columns .tgeek-lan-list{max-height:min(58vh,620px);flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain}@media(max-width:1100px){.tgeek-panel .tgeek-overview-columns{grid-template-columns:minmax(0,1fr)}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:initial}.tgeek-panel .tgeek-overview-columns .tgeek-lan-list{max-height:none}}@media(max-width:500px){.tgeek-panel .tgeek-overview-columns .tgeek-net-cards{grid-template-columns:minmax(0,1fr)!important}}',
                '.tgeek-panel .tgeek-metric-progress{height:5px;width:100%;border:0;border-radius:4px;accent-color:#5b9bea}.tgeek-panel{--tg-border:#d4dce7;--tg-gap:10px}.tgeek-panel .tgeek-box,.tgeek-panel .tgfm-chart-card{border:1px solid var(--tg-border);border-radius:10px;padding:12px;margin-top:10px}.tgeek-panel h3{font-size:16px;margin:0}.tgeek-panel h4{font-size:14px}.tgeek-panel .tgeek-pve-summary{gap:8px;grid-template-columns:repeat(4,minmax(0,1fr));margin:10px 0}.tgeek-panel .tgeek-card{padding:10px;border:1px solid var(--tg-border);border-radius:8px;box-shadow:none}.tgeek-panel .tgeek-pve-summary .tgeek-card{gap:5px}.tgeek-panel .tgeek-pve-summary strong{font-size:clamp(18px,2vw,25px)}.tgeek-panel .tgeek-pve-summary small{font-size:12px;opacity:.7}.tgeek-panel .tgeek-traffic-rates{gap:8px;margin:12px 0}.tgeek-panel .tgeek-traffic-rates strong{font-size:clamp(22px,2.5vw,30px)}.tgeek-panel .tgeek-traffic-rates>div:first-child strong,.tgeek-panel .tgeek-down{color:#9270df}.tgeek-panel .tgeek-traffic-rates>div:nth-child(2) strong,.tgeek-panel .tgeek-up{color:#5b9bea}.tgeek-panel .tgeek-net-card{height:auto;padding:11px;border-radius:8px;background:rgba(128,128,128,.035)}.tgeek-panel .tgeek-net-cards{gap:8px}.tgeek-panel .tgeek-net-mini{display:flex;justify-content:space-between;gap:10px;margin:10px 0 5px;font-size:15px;flex-wrap:wrap}.tgeek-panel .tgeek-net-subline{display:block;opacity:.7;font-size:11px}.tgeek-panel .tgeek-compact-fold{border-top:1px solid var(--tg-border);padding-top:7px;margin-top:8px;font-size:12px}.tgeek-panel .tgeek-compact-fold>summary{font-size:12px;font-weight:500;opacity:.85}.tgeek-panel .tgeek-compact-fold[open]>summary{margin-bottom:8px}.tgeek-panel .tgeek-compact-fold canvas{max-height:150px;object-fit:contain}.tgeek-panel .tgeek-net-grid{gap:7px;margin-top:8px;font-size:12px}.tgeek-panel .tgeek-lan-list{max-height:300px;overflow:auto;margin-top:8px}.tgeek-panel .tgeek-lan-list .tgeek-compact-fold{border-top:0;border-bottom:1px solid var(--tg-border);margin:0;padding:7px 2px}.tgeek-panel .tgeek-lan-row{display:inline-grid;grid-template-columns:minmax(125px,1fr) 56px 100px 100px;align-items:center;gap:10px;width:calc(100% - 18px);vertical-align:middle}.tgeek-panel .tgeek-lan-name{display:flex;flex-direction:column;min-width:0;gap:2px}.tgeek-panel .tgeek-lan-name strong,.tgeek-panel .tgeek-lan-name small{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}.tgeek-panel .tgeek-lan-name small{opacity:.65}.tgeek-panel .tgeek-lan-detail{display:flex;flex-wrap:wrap;gap:7px 16px;overflow-wrap:anywhere;padding:7px 12px}.tgeek-panel .tgeek-status{border-radius:12px;background:rgba(128,128,128,.12);padding:3px 6px;text-align:center;font-size:11px}.tgeek-panel .tgeek-status.is-up{background:rgba(74,157,115,.13);color:#32825d}.tgeek-panel .tgeek-status.is-down{color:#b75c5c}.tgeek-panel .tgeek-table-scroll{max-height:300px;overflow:auto}.tgeek-panel .tgeek-table-scroll table{font-size:12px}.tgeek-panel .tgeek-meta{font-size:12px;opacity:.75;margin-bottom:8px}.tgeek-panel .tgfm-root{border:0;padding:0;margin:12px 0}.tgeek-panel .tgfm-root>details>summary{font-size:16px}.tgeek-panel .tgfm-metric{padding:10px;border-radius:8px}.tgeek-panel .tgeek-unified-footer{display:block;text-align:center;white-space:nowrap;overflow-x:auto;padding:12px 6px;font-size:12px}.tgeek-panel .tgeek-unified-footer strong{font-size:12px}@media(max-width:650px){.tgeek-panel .tgeek-pve-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.tgeek-panel .tgeek-lan-row{grid-template-columns:minmax(95px,1fr) 45px 78px 78px;gap:5px;font-size:11px}.tgeek-panel .tgeek-unified-footer{font-size:10px}.tgeek-panel .tgeek-unified-footer strong{font-size:10px}}'

                , '.tgeek-panel .tgeek-overview-columns{align-items:stretch}.tgeek-panel .tgeek-overview-column:first-child>.tgeek-box{flex:initial;box-sizing:border-box}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:1 1 auto;display:flex;flex-direction:column;min-height:0;box-sizing:border-box}.tgeek-panel .tgeek-pve-heading,.tgeek-panel .tgeek-traffic-top{min-height:24px;margin-bottom:10px}.tgeek-panel .tgeek-overview-columns .tgeek-pve-summary{margin-top:0}.tgeek-panel .tgeek-overview-columns .tgeek-pve-cores{grid-template-columns:repeat(2,minmax(0,1fr))}.tgeek-panel .tgeek-overview-column{min-height:0}.tgeek-panel .tgeek-overview-columns .tgeek-pve-summary{grid-template-columns:repeat(3,minmax(0,1fr))}@media(max-width:1200px){.tgeek-panel .tgeek-overview-columns .tgeek-pve-cores{grid-template-columns:minmax(0,1fr)}}@media(max-width:900px){.tgeek-panel .tgeek-overview-column:first-child>.tgeek-box,.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:initial}}@media(max-width:650px){.tgeek-panel .tgeek-overview-columns .tgeek-pve-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.tgeek-panel .tgeek-overview-columns .tgeek-pve-summary>.tgeek-card:last-child:nth-child(odd){grid-column:1/-1}}'
                , '.tgeek-panel .tgeek-cpu-trend{margin-top:4px}.tgeek-panel .tgeek-cpu-trend-meta{display:flex;justify-content:space-between;gap:10px;font-size:11px;margin-bottom:5px}.tgeek-panel .tgeek-cpu-trend-meta>span{color:#5b9bea}.tgeek-panel .tgeek-cpu-trend-meta small{font-size:10px;opacity:.65}.tgeek-panel .tgeek-cpu-trend-plot{display:grid;grid-template-columns:43px minmax(0,1fr);gap:7px;height:68px;min-height:68px}.tgeek-panel .tgeek-cpu-trend-axis{display:flex;flex-direction:column;justify-content:space-between;text-align:right;font-size:10px;padding:3px 0;color:#758397}.tgeek-panel .tgeek-cpu-trend-plot svg{display:block;width:100%;height:68px;min-height:68px;overflow:visible}.tgeek-panel .tgeek-cpu-trend-time{display:flex;justify-content:space-between;margin:4px 0 0 50px;font-size:10px;opacity:.65}'
                , '.tgeek-panel .tgeek-lan-volume{display:flex;flex-direction:column;gap:3px;min-width:0}.tgeek-panel .tgeek-lan-volume small{font-size:10px;opacity:.7;overflow-wrap:anywhere}.tgeek-panel .tgeek-lan-row{grid-template-columns:minmax(95px,1fr) 40px minmax(86px,.75fr) minmax(86px,.75fr)!important}.tgeek-panel .tgeek-lan-list{max-height:320px}@media(max-width:500px){.tgeek-panel .tgeek-lan-row{grid-template-columns:minmax(90px,1fr) 36px 78px 78px!important}}'
                , '@media(max-width:900px){.tgeek-panel{width:100%;max-width:100%;min-width:0;box-sizing:border-box;container-type:inline-size}.tgeek-panel *{box-sizing:border-box}.tgeek-panel .tgeek-box,.tgeek-panel .tgfm-root,.tgeek-panel .tgfm-chart-card{min-width:0;max-width:100%}.tgeek-panel .tgeek-lan-row{width:calc(100% - 18px)}@container(max-width:900px){.tgeek-panel .tgfm-chart-grid{grid-template-columns:minmax(0,1fr)}.tgeek-panel .tgeek-overview-columns{grid-template-columns:minmax(0,1fr)}.tgeek-panel .tgeek-pve-cores{grid-template-columns:minmax(0,1fr)!important}}@container(max-width:500px){.tgeek-panel .tgfm-rank-row{grid-template-columns:18px minmax(70px,1fr) 65px;gap:5px}.tgeek-panel .tgfm-rank-row .tgfm-rank-plot{display:none}.tgeek-panel .tgfm-donut-wrap{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.tgeek-panel .tgeek-lan-row{grid-template-columns:minmax(60px,1fr) 36px minmax(55px,.7fr) minmax(55px,.7fr)!important;gap:4px}.tgeek-panel .tgeek-net-cards{grid-template-columns:minmax(0,1fr)!important}.tgeek-panel .tgeek-pve-summary{grid-template-columns:repeat(2,minmax(0,1fr))!important}}}',
                '@media(max-width:1100px){.tgeek-panel .tgeek-overview-columns .tgeek-lan-list{max-height:none;overflow:visible}}',
                '.tgeek-panel .tgeek-overview-column:last-child,.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{width:100%;min-width:0;min-height:0;box-sizing:border-box}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:1 1 auto;display:flex;flex-direction:column;align-self:stretch;height:auto;max-width:100%}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact .tgeek-lan-list{flex:1 1 auto;min-height:0;max-height:none;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;margin-top:6px}.tgeek-panel .tgeek-lan-list .tgeek-compact-fold{min-width:0}.tgeek-panel .tgeek-lan-list .tgeek-lan-row{display:grid;grid-template-columns:minmax(0,1fr) 48px minmax(72px,.8fr) minmax(72px,.8fr);gap:6px;width:calc(100% - 18px);min-width:0;box-sizing:border-box}.tgeek-panel .tgeek-lan-name,.tgeek-panel .tgeek-lan-name strong,.tgeek-panel .tgeek-lan-name small{min-width:0;white-space:normal;overflow-wrap:anywhere}.tgeek-panel .tgeek-lan-volume{min-width:0;overflow-wrap:anywhere}.tgeek-panel .tgeek-lan-volume b{font-size:11px;white-space:nowrap}.tgeek-panel .tgeek-lan-volume small{display:block;font-size:9px;line-height:1.2;white-space:normal;overflow-wrap:anywhere}.tgeek-panel .tgeek-lan-row .tgeek-status{white-space:nowrap}@container(max-width:500px){.tgeek-panel .tgeek-lan-list .tgeek-lan-row{grid-template-columns:minmax(0,1fr) 40px minmax(58px,.8fr) minmax(58px,.8fr);gap:4px}.tgeek-panel .tgeek-lan-volume b{font-size:10px}}',
                '.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{min-height:0}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact> .tgeek-lan-list{flex:1 1 0%;height:auto;min-height:0!important;max-height:none!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain}@media(max-width:1100px){.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:initial}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact>.tgeek-lan-list{flex:0 1 auto;height:auto;max-height:min(70vh,700px);min-height:0}}',
                '.tgeek-panel .tgeek-overview-column:last-child{min-height:0}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:1 1 0px!important;display:flex;flex-direction:column;min-height:0;height:100%;width:100%;box-sizing:border-box}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact>.tgeek-lan-list{flex:1 1 0px!important;height:0!important;min-height:0!important;max-height:none!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain}@media(max-width:1100px){.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:initial!important;height:auto}.tgeek-panel .tgeek-overview-column:last-child>.tgeek-lan-compact>.tgeek-lan-list{flex:0 1 auto!important;height:auto!important;max-height:min(70vh,700px)!important;min-height:0}}',
            ].join('\n')),

            E('div',{class:'tgeek-snapshot-toolbar',style:'display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:8px 0'},[
                snapshotStatus(result),
                E('button',{class:'cbi-button cbi-button-action tgeek-snapshot-refresh',type:'button',click:()=>{
                    this.refreshSnapshot();
                    if(this.pveCpuPoll)this.pveCpuPoll();
                }},'手动刷新全量数据')
            ]),
            E('div',{class:'tgeek-overview-columns'},[
                E('div',{class:'tgeek-overview-column'},[
                    ...(usePveCpu ? pveNodes : [localCpuNode]),
                    E('section', { class: 'tgeek-box tgeek-network-live' }, [
                        this.rateControls(),
                        ...(rateStale ? [E('p', { class: 'tgeek-alert tgeek-rate-warning' }, '采集暂不可用；速率暂停，累计值为最近一次有效数据。')] : []),
                        ...networkCards(network, stale, (() => {
                            const line = (output || '').split('\n').find(x => x.startsWith('TGEEK_PVE\t'));
                            try { return line ? JSON.parse(line.slice(10)) : null; } catch (e) { return null; }
                        })())
                    ]),
                    nicPanel(hardware,network,stale)
                ]),
                E('div',{class:'tgeek-overview-column'},[
                    devicePanel(output || '', this.flowState, stale)
                ])
            ]),
            ...(hardwareOnly ? [] : this.renderExtras())

        ]);

        this.rootNode = root;
        this.startRateHeartbeat(root);

        // Probe the configured PVE exporter immediately, then refresh it independently
        // of the full sensor snapshot. This lets OpenWrt 25 show host CPU without a
        // manual full refresh and keeps slow PVE responses out of the network heartbeat.
        if (!this.pveCpuPoll) {
            let detachedSince = 0;
            const markPveFailure = () => {
                this.pveTrend.lastError = true;
                const status = root.querySelector('.tgeek-pve-sample-status');
                if (status) status.textContent = pveSampleStatus(this.pveTrend, Date.now());
            };
            this.pveCpuPoll = () => {
                if (!root.isConnected) {
                    if (!detachedSince) detachedSince = Date.now();
                    // LuCI may register the poll before attaching the returned DOM.
                    // Give the initial mount a short grace period before cleaning up.
                    if (Date.now() - detachedSince < 3000)
                        return Promise.resolve();
                    poll.remove(this.pveCpuPoll);
                    this.pveCpuPoll = null;
                    return Promise.resolve();
                }
                detachedSince = 0;
                if (document.visibilityState === 'hidden' || this.pveCpuBusy)
                    return Promise.resolve();
                this.pveCpuBusy = true;
                return fs.exec(readPve, []).then(response => {
                    const latest = response && response.code === 0 ? (response.stdout || '') : '';
                    const line = latest.split('\n').find(row => row.startsWith('TGEEK_PVE\t'));
                    if (!line) { markPveFailure(); return; }
                    let data;
                    try { data = JSON.parse(line.slice('TGEEK_PVE\t'.length)); }
                    catch (e) { markPveFailure(); return; }
                    if (!data || typeof data.host !== 'string' ||
                        !(typeof data.sensors === 'string' || (data.temperatures && typeof data.temperatures === 'object'))) {
                        markPveFailure();
                        return;
                    }
                    const updated = pvePanel(latest, this.pveTrend, Date.now());
                    const current = (this.pveCpuNode && this.pveCpuNode.isConnected && this.pveCpuNode) ||
                        root.querySelector('.tgeek-local-cpu') || root.querySelector('.tgeek-host-cpu');
                    if (updated.length && current) {
                        current.replaceWith(updated[0]);
                        this.pveCpuNode = updated[0];
                        this.localCpuNode = null;
                        if (this.localCpuPoll) {
                            poll.remove(this.localCpuPoll);
                            this.localCpuPoll = null;
                        }
                    }
                    // PVE host NVMe temperature lives in this response too. The
                    // dashboard inventory was created before the async response,
                    // so refresh that small temperature node in place.
                    const diskTemperatureNode = this.diskTemperatureNode;
                    if (diskTemperatureNode && diskTemperatureNode.isConnected)
                        diskTemperatureNode.replaceChildren(this.diskDetails({ output: latest, stale: false }));
                }).catch(() => { markPveFailure(); })
                  .finally(() => { this.pveCpuBusy = false; });
            };
            poll.add(this.pveCpuPoll, 5);
            // LuCI attaches the returned root after render() completes.
            let mountAttempts = 0;
            const startPvePoll = () => {
                if (!this.pveCpuPoll) return;
                if (root.isConnected) {
                    this.pveCpuPoll();
                    return;
                }
                if (++mountAttempts < 20)
                    window.setTimeout(startPvePoll, 100);
            };
            window.setTimeout(startPvePoll, 0);
        }

        // This read endpoint starts a bounded server-side refresh only when its
        // 30-second snapshot has expired; rendering never waits for the scan.
        this.devicePoll = () => {
            if (!root.isConnected) {
                poll.remove(this.devicePoll);
                this.devicePoll = null;
                return Promise.resolve();
            }
            if (document.hidden || this.deviceSnapshotBusy) return Promise.resolve();
            this.deviceSnapshotBusy = true;
            return this.load().then(result => {
                const sampledAt = Number(result && result.sampledAt) || 0;
                this.dataStale = !!(result && result.stale);
                this.dataError = !!(result && result.error);
                const status = root.querySelector('.tgeek-snapshot-status');
                if (status) status.textContent = snapshotStatusText(result || { error:true });
                if (!sampledAt || sampledAt <= (Number(this.dataSampledAt) || 0)) return;
                this.applyFullSnapshot(result);
            }).catch(() => { /* retain the last valid device counters */ })
              .finally(() => { this.deviceSnapshotBusy = false; });
        };
        poll.add(this.devicePoll, 5);
        // CPU, memory, temperature and traffic are read from atomic /tmp snapshots.
        // A lightweight snapshot heartbeat updates existing text/progress nodes in place.
        return root;

    }

});

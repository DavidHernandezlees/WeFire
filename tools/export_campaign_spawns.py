"""Export fixed-roster campaign waves and standard arena rules from the WeFire 4.34.0 APK."""
import argparse
from functools import lru_cache
import json
from pathlib import Path
import re
import struct
from zipfile import ZipFile


def number(data, offset):
    return struct.unpack_from('<i', data, offset)[0]


def count(data, offset, limit=256):
    value = number(data, offset)
    if not 0 <= value <= limit:
        raise ValueError('unsupported record count')
    return value


def seconds_ms(data, offset):
    seconds, = struct.unpack_from('<f', data, offset)
    if not 0 <= seconds <= 300:
        raise ValueError('invalid interval')
    return round(seconds * 1000)


def name_at(data, offset, size):
    return data[offset:offset + size].split(b'\0')[0].decode('utf-8')


class Client:
    """Read the object directory and external references of Unity 2017 resource files."""

    def __init__(self, archive):
        self.archive = archive
        data, _, external = self.file('globalgamemanagers')
        self.resources = {}
        for match in re.finditer(rb'(?:bin|prefabs/sections)/[a-z0-9_./-]+', data):
            if number(data, match.start() - 4) != len(match[0]):
                continue
            file_id, path_id = struct.unpack_from('<iq', data, (match.end() + 3) & ~3)
            if 0 < file_id < len(external):
                self.resources[match[0].decode()] = (external[file_id], path_id)

    @lru_cache(maxsize=12)
    def file(self, filename):
        data = self.archive.read('assets/bin/Data/' + filename)
        base, = struct.unpack_from('>I', data, 12)
        pos = data.index(0, 20) + 5
        tree = data[pos]
        types = []
        type_count = number(data, pos + 1)
        pos += 5
        for _ in range(type_count):
            kind = number(data, pos)
            types.append(kind)
            pos += 23 + (16 if kind == 114 else 0)
            if tree:
                nodes, size = struct.unpack_from('<ii', data, pos)
                pos += 8 + 24 * nodes + size
        objects = {}
        object_count = number(data, pos)
        pos += 4
        for _ in range(object_count):
            pos = (pos + 3) & ~3
            key, start, size, index = struct.unpack_from('<qIII', data, pos)
            objects[key] = (types[index], base + start, size)
            pos += 20
        script_count = number(data, pos)
        pos += 4
        for _ in range(script_count):
            pos = ((pos + 7) & ~3) + 8
        external = [filename]
        file_count = number(data, pos)
        pos += 4
        for _ in range(file_count):
            pos = data.index(0, pos) + 21
            end = data.index(0, pos)
            external.append(data[pos:end].decode().split('/')[-1])
            pos = end + 1
        return data, objects, external

    def object(self, ref):
        filename, key = ref
        data, objects, _ = self.file(filename)
        kind, start, size = objects[key]
        return kind, data[start:start + size]

    def reference(self, filename, data, pos):
        file_id, key = struct.unpack_from('<iq', data, pos)
        return self.file(filename)[2][file_id], key

    def table(self, name):
        _, asset = self.object(self.resources['bin/' + name])
        pos = (number(asset, 0) + 7) & ~3
        data = asset[pos + 4:pos + 4 + number(asset, pos)]
        size, rows = struct.unpack_from('<II', data, 8)
        start = number(data, 132)
        if data[:4] != b'MSES' or start + size * rows != len(data):
            raise ValueError('invalid client table: ' + name)
        return [data[i:i + size] for i in range(start, len(data), size)]

    def task(self, key):
        filename, path_id = self.resources[key]
        _, obj = self.object((filename, path_id))
        for i in range(1, number(obj, 0)):
            ref = self.reference(filename, obj, 4 + i * 12)
            kind, data = self.object(ref)
            if kind == 114:
                _, script = self.object(self.reference(ref[0], data, 16))
                if name_at(script, 4, number(script, 0)) == 'FTaskLevel':
                    return data
        raise ValueError('missing mission component')


# Match original unit names to actors supported by the offline renderer and AI.
ACTORS = {
    'grunt':'步兵', 'grenadier':'手雷兵', 'sniper':'狙击手', 'runner':'冲锋兵',
    'medic':'医疗兵 护士', 'shotgun':'霰弹兵', 'engineer':'工程师 机械师',
    'shield':'盾牌兵', 'bomber':'爆破兵 自爆狗 纵火犯', 'trainer':'驯兽师 驯兽专家',
    'captor':'绑匪', 'civilian':'男人质 女人质', 'truck':'卡车', 'armor':'装甲车',
    'tank':'坦克', 'heli':'直升机', 'drone':'UAV', 'canister':'毒罐',
    'infested':'生化狂徒 狂徒 过载者 过载 僵尸狗 生化射手 射手 游荡者 军曹 饲物 游荡的生化狂徒 生化军曹 变异军犬 生化追击者',
    'gunner':'武器专家', 'boss':'悍匪 舞王 监工·马克 超级舞王 血腥玛丽 黑狗 玫瑰玛丽 指挥官 自爆博士 双枪杰克 黑蟒 J先生 黑枪客 Z将军 鬣狗',
}
KINDS = {name:kind for kind, names in ACTORS.items() for name in names.split()}


def roster(data, units):
    """Decode fixed-size unit entries, nested vehicle occupants and wave boundaries."""
    def soldier(offset):
        unit = number(data, offset + 32)
        if unit <= 0 or unit not in units:
            raise ValueError('unresolved soldier')
        return [unit, seconds_ms(data, offset)]

    pos = 76
    waves = []
    for _ in range(count(data, 72)):
        header = (pos + 4 + count(data, pos, 512) + 3) & ~3
        wave_delay = seconds_ms(data, header + 24)
        capacity = count(data, header + 16)
        vehicles = count(data, header + 116)
        pos = header + 120
        events = []
        vehicle_time = 0
        for _ in range(vehicles):
            vehicle_id = -number(data, pos + 4)
            if vehicle_id >= 0 or vehicle_id not in units:
                raise ValueError('unresolved vehicle')
            vehicle_time += seconds_ms(data, pos)
            events.append([vehicle_id, vehicle_time])
            occupants = count(data, pos + 44)
            pos += 48
            passenger_time = vehicle_time
            for _ in range(occupants):
                unit, delay = soldier(pos)
                passenger_time += delay
                events.append([unit, passenger_time])
                pos += 80
        pos += 20
        soldiers = count(data, pos)
        pos += 4
        infantry_time = 0
        for _ in range(soldiers):
            unit, delay = soldier(pos)
            infantry_time += delay
            events.append([unit, infantry_time])
            pos += 80
        pos += 20
        waves.append([wave_delay, capacity, sorted(events, key=lambda event: event[1])])
    if not waves or pos + 12 != len(data):
        raise ValueError('incomplete mission layout')
    return waves


def export(archive, output):
    client = Client(archive)
    units = {}
    objective_groups = {}
    for table, offset, sign in [('soldierbase', 86, 1), ('vehiclebase', 140, -1)]:
        for row in client.table(table):
            name = name_at(row, offset, 64).removeprefix('精英')
            if name in KINDS:
                unit_id = sign * number(row, 0)
                units[unit_id] = KINDS[name]
                if sign == 1 and number(row, 554):
                    objective_groups[unit_id] = number(row, 554)
    tasks = {number(r, 0):r for r in client.table('subleveltaskdesc')}
    missions = {}
    used = set()
    for row in client.table('subleveldesc'):
        stage = number(row, 0)
        if not (1 <= stage // 1000000 <= 5 and 1 <= stage // 1000 % 1000 <= 4 and 0 < stage % 1000 < 100):
            continue
        path = name_at(row, 272, 128).lower().removeprefix('$(resources)')
        if path not in client.resources:
            continue
        try:
            waves = roster(client.task(path), units)
        except (ValueError, struct.error):
            # Dynamic spawn templates have a different layout. Do not substitute guessed records.
            continue
        goals = []
        protected = None
        for i in range(10):
            kind, a, b = struct.unpack_from('<3i', tasks[stage], 204 + i * 228)
            if i < 3:
                goals.append(b if kind == 5 else a if kind == 13 else 0)
            elif kind == 13:
                protected = a
        missions[stage] = [goals, protected, waves]
        used.update(unit for _, _, events in waves for unit, _ in events)
    compact = lambda data: json.dumps(data, ensure_ascii=True, separators=(',', ':'))
    arenas = []
    for row in client.table('multiplayermap'):
        # The ordinary elimination mode is zero. Exclude training and non-elimination modes.
        if number(row, 1219) != 0 or number(row, 1040) != 0:
            continue
        minimum, maximum = struct.unpack_from('<2i', row, 1044)
        scores = list(struct.unpack_from('<5i', row, 1052))
        duration, respawn = struct.unpack_from('<2i', row, 1072)
        invincible, = struct.unpack_from('<f', row, 1084)
        arenas.append(dict(id=number(row, 0), name=name_at(row, 388, 64), free=bool(row[1088]),
                           minimum=minimum, maximum=maximum, scores=scores,
                           duration=duration, respawn=respawn, invincible=invincible))
    lines = ['/* Generated by tools/export_campaign_spawns.py from the 4.34.0 client. */',
             '(function(root){', 'const actors=' + compact({k:units[k] for k in sorted(used)}) + ';',
             'const groups=' + compact({k:objective_groups[k] for k in sorted(used) if k in objective_groups}) + ';',
             'const missions={', ',\n'.join(f'"{k}":{compact(v)}' for k,v in sorted(missions.items())),
             '};', 'const arenas=' + compact(arenas) + ';', 'const data={actors,groups,missions,arenas};',
             "if(typeof module!=='undefined'&&module.exports)module.exports=data;else root.OpsSpawns=data;",
             "})(typeof window==='undefined'?globalThis:window);"]
    output.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'{len(missions)} fixed rosters, {sum(len(v[2]) for v in missions.values())} waves')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    with ZipFile(args.apk) as archive:
        export(archive, args.output)

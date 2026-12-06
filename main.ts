import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ============================================================================
// 1. Cube Constants, Cubie Model & Move Algebra (matches kit cube.mjs)
// ============================================================================

const FACES = 'URFDLB';
const MOVE_NAMES: readonly string[] = [
  'U', 'U2', "U'", 'R', 'R2', "R'", 'F', 'F2', "F'",
  'D', 'D2', "D'", 'L', 'L2', "L'", 'B', 'B2', "B'",
];

const INV_MOVE = new Uint8Array([
  2, 1, 0, 5, 4, 3, 8, 7, 6, 11, 10, 9, 14, 13, 12, 17, 16, 15,
]);

// 10 moves generating G1 = <U, R2, F2, D, L2, B2>
const G1_MOVES = new Uint8Array([0, 1, 2, 4, 7, 9, 10, 11, 13, 16]);
const IS_G1_MOVE = new Uint8Array(18);
for (let i = 0; i < 10; i++) IS_G1_MOVE[G1_MOVES[i]] = 1;

// 4 canonical non-G1 first moves (R, F, L, B); twins (R', F', L', B') satisfy G_k * T with G_k in {R2, F2, L2, B2}
const BASE_NON_G1_MOVES = new Uint8Array([3, 6, 12, 15]);
const TWIN_G1_MOVES = new Uint8Array([4, 7, 13, 16]);
const FIRST_MOVE_TO_TWING = new Int8Array(18).fill(-1);
FIRST_MOVE_TO_TWING[3] = 0;
FIRST_MOVE_TO_TWING[6] = 1;
FIRST_MOVE_TO_TWING[12] = 2;
FIRST_MOVE_TO_TWING[15] = 3;

const fc = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;

const CORNER_FACELET: readonly (readonly number[])[] = [
  [fc('U', 9), fc('R', 1), fc('F', 3)],
  [fc('U', 7), fc('F', 1), fc('L', 3)],
  [fc('U', 1), fc('L', 1), fc('B', 3)],
  [fc('U', 3), fc('B', 1), fc('R', 3)],
  [fc('D', 3), fc('F', 9), fc('R', 7)],
  [fc('D', 1), fc('L', 9), fc('F', 7)],
  [fc('D', 7), fc('B', 9), fc('L', 7)],
  [fc('D', 9), fc('R', 9), fc('B', 7)],
];

const EDGE_FACELET: readonly (readonly number[])[] = [
  [fc('U', 6), fc('R', 2)], [fc('U', 8), fc('F', 2)],
  [fc('U', 4), fc('L', 2)], [fc('U', 2), fc('B', 2)],
  [fc('D', 6), fc('R', 8)], [fc('D', 2), fc('F', 8)],
  [fc('D', 4), fc('L', 8)], [fc('D', 8), fc('B', 8)],
  [fc('F', 6), fc('R', 4)], [fc('F', 4), fc('L', 6)],
  [fc('B', 6), fc('L', 4)], [fc('B', 4), fc('R', 6)],
];

const CORNER_COLOR: readonly string[] = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR: readonly string[] = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

const BASIC_CP: readonly (readonly number[])[] = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];
const BASIC_CO: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const BASIC_EP: readonly (readonly number[])[] = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const BASIC_EO: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

class Cubie {
  cp: Uint8Array;
  co: Uint8Array;
  ep: Uint8Array;
  eo: Uint8Array;
  ref: number;

  constructor() {
    this.cp = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    this.co = new Uint8Array(8);
    this.ep = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    this.eo = new Uint8Array(12);
    this.ref = 0;
  }

  copyFrom(src: Cubie): void {
    this.cp.set(src.cp);
    this.co.set(src.co);
    this.ep.set(src.ep);
    this.eo.set(src.eo);
    this.ref = src.ref;
  }

  clone(): Cubie {
    const c = new Cubie();
    c.copyFrom(this);
    return c;
  }

  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
}

function mulCubie(a: Cubie, b: Cubie, out: Cubie): void {
  const acp = a.cp, aco = a.co, aep = a.ep, aeo = a.eo;
  const bcp = b.cp, bco = b.co, bep = b.ep, beo = b.eo;
  const ocp = out.cp, oco = out.co, oep = out.ep, oeo = out.eo;
  if (b.ref === 0) {
    for (let i = 0; i < 8; i++) {
      const f = bcp[i];
      ocp[i] = acp[f];
      const o = aco[f] + bco[i];
      oco[i] = o >= 3 ? o - 3 : o;
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const f = bcp[i];
      ocp[i] = acp[f];
      oco[i] = (3 - aco[f] + bco[i]) % 3;
    }
  }
  for (let i = 0; i < 12; i++) {
    const f = bep[i];
    oep[i] = aep[f];
    oeo[i] = aeo[f] ^ beo[i];
  }
  out.ref = a.ref ^ b.ref;
}

function invCubie(a: Cubie, out: Cubie): void {
  const acp = a.cp, aco = a.co, aep = a.ep, aeo = a.eo;
  const ocp = out.cp, oco = out.co, oep = out.ep, oeo = out.eo;
  if (a.ref === 0) {
    for (let i = 0; i < 8; i++) {
      const p = acp[i];
      ocp[p] = i;
      const o = aco[i];
      oco[p] = o === 0 ? 0 : 3 - o;
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const p = acp[i];
      ocp[p] = i;
      oco[p] = aco[i];
    }
  }
  for (let i = 0; i < 12; i++) {
    const p = aep[i];
    oep[p] = i;
    oeo[p] = aeo[i];
  }
  out.ref = a.ref;
}

function cubieEquals(a: Cubie, b: Cubie): boolean {
  if (a.ref !== b.ref) return false;
  for (let i = 0; i < 8; i++) if (a.cp[i] !== b.cp[i] || a.co[i] !== b.co[i]) return false;
  for (let i = 0; i < 12; i++) if (a.ep[i] !== b.ep[i] || a.eo[i] !== b.eo[i]) return false;
  return true;
}

function parseFacelets(raw: string): Cubie {
  const s = raw.trim();
  const c = new Cubie();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    const c0 = s[CORNER_FACELET[i][ori]];
    const c1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const c2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    for (let j = 0; j < 8; j++) {
      const cc = CORNER_COLOR[j];
      if (cc[0] === c0 && cc[1] === c1 && cc[2] === c2) {
        c.cp[i] = j;
        c.co[i] = ori;
        break;
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    for (let j = 0; j < 12; j++) {
      const ec = EDGE_COLOR[j];
      if (ec[0] === a && ec[1] === b) {
        c.ep[i] = j;
        c.eo[i] = 0;
        break;
      }
      if (ec[0] === b && ec[1] === a) {
        c.ep[i] = j;
        c.eo[i] = 1;
        break;
      }
    }
  }
  return c;
}

const IDENTITY_CUBIE = new Cubie();
const MOVE_CUBIES: Cubie[] = [];
for (let f = 0; f < 6; f++) {
  const m1 = new Cubie();
  for (let i = 0; i < 8; i++) { m1.cp[i] = BASIC_CP[f][i]; m1.co[i] = BASIC_CO[f][i]; }
  for (let i = 0; i < 12; i++) { m1.ep[i] = BASIC_EP[f][i]; m1.eo[i] = BASIC_EO[f][i]; }
  const m2 = new Cubie();
  mulCubie(m1, m1, m2);
  const m3 = new Cubie();
  mulCubie(m2, m1, m3);
  MOVE_CUBIES.push(m1, m2, m3);
}

function applyMovesCubie(start: Cubie, moves: readonly number[]): Cubie {
  let cur = start.clone();
  let nxt = new Cubie();
  for (let i = 0; i < moves.length; i++) {
    mulCubie(cur, MOVE_CUBIES[moves[i]], nxt);
    const tmp = cur;
    cur = nxt;
    nxt = tmp;
  }
  return cur;
}

function invertMoves(moves: readonly number[]): number[] {
  const out = new Array<number>(moves.length);
  for (let i = 0; i < moves.length; i++) out[i] = INV_MOVE[moves[moves.length - 1 - i]];
  return out;
}

function simplifyMoves(moves: readonly number[]): number[] {
  const a = moves.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i + 1 < a.length; i++) {
      const f1 = (a[i] / 3) | 0;
      const f2 = (a[i + 1] / 3) | 0;
      if (f1 === f2) {
        const sum = ((a[i] % 3) + 1 + (a[i + 1] % 3) + 1) & 3;
        if (sum === 0) a.splice(i, 2);
        else a.splice(i, 2, f1 * 3 + sum - 1);
        changed = true;
        break;
      }
      if (f1 === f2 + 3) {
        const tmp = a[i];
        a[i] = a[i + 1];
        a[i + 1] = tmp;
        changed = true;
        break;
      }
    }
  }
  return a;
}

// ============================================================================
// 2. 48 Octahedral Symmetries Derived from 3D Facelet Geometry
// ============================================================================

interface Vec3 { x: number; y: number; z: number }

const FACELET_POS: Vec3[] = new Array(54);
const FACELET_NRM: Vec3[] = new Array(54);
const FACE_NORMALS: readonly Vec3[] = [
  { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 },
  { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 },
];
const FACE_ROW_DIR: readonly Vec3[] = [
  { x: 0, y: 0, z: 1 }, { x: 0, y: -1, z: 0 }, { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: -1 }, { x: 0, y: -1, z: 0 }, { x: 0, y: -1, z: 0 },
];
const FACE_COL_DIR: readonly Vec3[] = [
  { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 1, y: 0, z: 0 },
  { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: -1, y: 0, z: 0 },
];

function faceletKey(p: Vec3, n: Vec3): number {
  return ((((p.x + 1) * 3 + (p.y + 1)) * 3 + (p.z + 1)) * 27) +
    (((n.x + 1) * 3 + (n.y + 1)) * 3 + (n.z + 1));
}

const FACELET_LOOKUP = new Map<number, number>();
for (let f = 0; f < 6; f++) {
  const n = FACE_NORMALS[f], rd = FACE_ROW_DIR[f], cd = FACE_COL_DIR[f];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const idx = f * 9 + r * 3 + c;
      const p: Vec3 = {
        x: n.x + (r - 1) * rd.x + (c - 1) * cd.x,
        y: n.y + (r - 1) * rd.y + (c - 1) * cd.y,
        z: n.z + (r - 1) * rd.z + (c - 1) * cd.z,
      };
      FACELET_POS[idx] = p;
      FACELET_NRM[idx] = n;
      FACELET_LOOKUP.set(faceletKey(p, n), idx);
    }
  }
}

function buildSymFromTransform(tf: (v: Vec3) => Vec3, det: number): Cubie {
  const sym = new Cubie();
  sym.ref = det < 0 ? 1 : 0;
  const fmap = new Int8Array(54);
  const invFmap = new Int8Array(54);
  for (let i = 0; i < 54; i++) {
    const dest = FACELET_LOOKUP.get(faceletKey(tf(FACELET_POS[i]), tf(FACELET_NRM[i])))!;
    fmap[i] = dest;
    invFmap[dest] = i;
  }
  const cOf = new Int8Array(54).fill(-1);
  const cOri = new Int8Array(54);
  for (let c = 0; c < 8; c++) for (let k = 0; k < 3; k++) { cOf[CORNER_FACELET[c][k]] = c; cOri[CORNER_FACELET[c][k]] = k; }
  for (let to = 0; to < 8; to++) {
    const from = cOf[invFmap[CORNER_FACELET[to][0]]];
    sym.cp[to] = from;
    sym.co[to] = cOri[fmap[CORNER_FACELET[from][0]]];
  }
  const eOf = new Int8Array(54).fill(-1);
  const eOri = new Int8Array(54);
  for (let e = 0; e < 12; e++) for (let k = 0; k < 2; k++) { eOf[EDGE_FACELET[e][k]] = e; eOri[EDGE_FACELET[e][k]] = k; }
  for (let to = 0; to < 12; to++) {
    const from = eOf[invFmap[EDGE_FACELET[to][0]]];
    sym.ep[to] = from;
    sym.eo[to] = eOri[fmap[EDGE_FACELET[from][0]]];
  }
  return sym;
}

const SYM_GEN_URF3 = buildSymFromTransform((v) => ({ x: v.y, y: v.z, z: v.x }), 1);
const SYM_GEN_F2 = buildSymFromTransform((v) => ({ x: -v.x, y: -v.y, z: v.z }), 1);
const SYM_GEN_U4 = buildSymFromTransform((v) => ({ x: -v.z, y: v.y, z: v.x }), 1);
const SYM_GEN_LR2 = buildSymFromTransform((v) => ({ x: -v.x, y: v.y, z: v.z }), -1);

const SYM_CUBIE: Cubie[] = new Array(48);
const SYM_INV_CUBIE: Cubie[] = new Array(48);
{
  const tmp1 = new Cubie();
  const tmp2 = new Cubie();
  const curA = new Cubie();
  for (let a = 0; a < 3; a++) {
    const curB = curA.clone();
    for (let b = 0; b < 2; b++) {
      const curC = curB.clone();
      for (let c = 0; c < 4; c++) {
        const curD = curC.clone();
        for (let d = 0; d < 2; d++) {
          const idx = a * 16 + b * 8 + c * 2 + d;
          SYM_CUBIE[idx] = curD.clone();
          const inv = new Cubie();
          invCubie(curD, inv);
          SYM_INV_CUBIE[idx] = inv;
          mulCubie(curD, SYM_GEN_LR2, tmp1);
          curD.copyFrom(tmp1);
        }
        mulCubie(curC, SYM_GEN_U4, tmp1);
        curC.copyFrom(tmp1);
      }
      mulCubie(curB, SYM_GEN_F2, tmp1);
      curB.copyFrom(tmp1);
    }
    mulCubie(curA, SYM_GEN_URF3, tmp2);
    curA.copyFrom(tmp2);
  }
}

const SYM_MULT = new Uint8Array(48 * 48);
const SYM_MULT16 = new Uint8Array(16 * 16);
const SYM_INV = new Uint8Array(48);
const SYM_MOVE = new Uint8Array(48 * 18);
const SYM_MOVE_INV = new Uint8Array(48 * 18);

{
  const tmp1 = new Cubie();
  const tmp2 = new Cubie();
  for (let i = 0; i < 48; i++) {
    for (let j = 0; j < 48; j++) {
      mulCubie(SYM_CUBIE[i], SYM_CUBIE[j], tmp1);
      for (let k = 0; k < 48; k++) {
        if (cubieEquals(tmp1, SYM_CUBIE[k])) {
          SYM_MULT[i * 48 + j] = k;
          if (i < 16 && j < 16) SYM_MULT16[i * 16 + j] = k;
          if (k === 0) SYM_INV[i] = j;
          break;
        }
      }
    }
  }
  for (let s = 0; s < 48; s++) {
    for (let m = 0; m < 18; m++) {
      mulCubie(SYM_INV_CUBIE[s], MOVE_CUBIES[m], tmp1);
      mulCubie(tmp1, SYM_CUBIE[s], tmp2);
      for (let m2 = 0; m2 < 18; m2++) {
        if (cubieEquals(tmp2, MOVE_CUBIES[m2])) {
          SYM_MOVE[s * 18 + m] = m2;
          break;
        }
      }
    }
  }
  for (let s = 0; s < 48; s++) {
    const si = SYM_INV[s];
    for (let m = 0; m < 18; m++) SYM_MOVE_INV[s * 18 + m] = SYM_MOVE[si * 18 + m];
  }
}

const CONJ_TMP = new Cubie();
function conjCubie(x: Cubie, s: number, out: Cubie): void {
  mulCubie(SYM_INV_CUBIE[s], x, CONJ_TMP);
  mulCubie(CONJ_TMP, SYM_CUBIE[s], out);
}

// ============================================================================
// 3. Coordinate Encoders, Decoders & Shared Raw Move Tables
// ============================================================================

const COMB = new Int32Array(13 * 5);
for (let n = 0; n <= 12; n++) {
  COMB[n * 5] = 1;
  for (let k = 1; k <= 4 && k <= n; k++) {
    COMB[n * 5 + k] = COMB[(n - 1) * 5 + k - 1] + COMB[(n - 1) * 5 + k];
  }
}

function getTwist(c: Cubie): number {
  let t = 0;
  const co = c.co;
  for (let i = 0; i < 7; i++) t = t * 3 + co[i];
  return t;
}

function setTwist(c: Cubie, twist: number): void {
  let sum = 0, t = twist;
  for (let i = 6; i >= 0; i--) {
    const v = t % 3;
    c.co[i] = v;
    sum += v;
    t = (t / 3) | 0;
  }
  c.co[7] = (3 - (sum % 3)) % 3;
}

function getFlip(c: Cubie): number {
  let f = 0;
  const eo = c.eo;
  for (let i = 0; i < 11; i++) f = (f << 1) | eo[i];
  return f;
}

function setFlip(c: Cubie, flip: number): void {
  let parity = 0, f = flip;
  for (let i = 10; i >= 0; i--) {
    const b = f & 1;
    c.eo[i] = b;
    parity ^= b;
    f >>>= 1;
  }
  c.eo[11] = parity;
}

function getSlice(c: Cubie): number {
  let idx = 0, k = 4;
  const ep = c.ep;
  for (let i = 11; i >= 0; i--) {
    if (ep[i] >= 8) {
      k--;
      if (k === 0) break;
    } else {
      idx += COMB[i * 5 + (k - 1)];
    }
  }
  return idx;
}

function setSlice(c: Cubie, slice: number): void {
  let idx = slice, k = 4, sl = 8, other = 0;
  for (let i = 11; i >= 0; i--) {
    if (k > 0) {
      const cnt = COMB[i * 5 + (k - 1)];
      if (idx < cnt) {
        c.ep[i] = sl++;
        k--;
      } else {
        idx -= cnt;
        c.ep[i] = other++;
      }
    } else {
      c.ep[i] = other++;
    }
  }
}

function encodePerm8(arr: Uint8Array, offset: number): number {
  let code = 0;
  for (let i = 0; i < 7; i++) {
    let smaller = 0;
    const v = arr[offset + i];
    for (let j = i + 1; j < 8; j++) if (arr[offset + j] < v) smaller++;
    code = (code + smaller) * (7 - i);
  }
  return code;
}

const DEC8_AVAIL = new Uint8Array(8);
function decodePerm8(code: number, out: Uint8Array, offset: number): void {
  for (let i = 0; i < 8; i++) DEC8_AVAIL[i] = i;
  let rem = code, fact = 5040, len = 8;
  for (let i = 0; i < 8; i++) {
    const idx = (rem / fact) | 0;
    rem -= idx * fact;
    out[offset + i] = DEC8_AVAIL[idx];
    len--;
    for (let j = idx; j < len; j++) DEC8_AVAIL[j] = DEC8_AVAIL[j + 1];
    if (i < 7) fact = (fact / (7 - i)) | 0;
  }
}

function encodePerm4(a0: number, a1: number, a2: number, a3: number): number {
  let c0 = 0;
  if (a1 < a0) c0++;
  if (a2 < a0) c0++;
  if (a3 < a0) c0++;
  let c1 = 0;
  if (a2 < a1) c1++;
  if (a3 < a1) c1++;
  return (c0 * 3 + c1) * 2 + (a3 < a2 ? 1 : 0);
}

function encodeTuple4(p0: number, p1: number, p2: number, p3: number): number {
  const r0 = p0;
  const r1 = p1 - (p1 > p0 ? 1 : 0);
  const r2 = p2 - (p2 > p0 ? 1 : 0) - (p2 > p1 ? 1 : 0);
  const r3 = p3 - (p3 > p0 ? 1 : 0) - (p3 > p1 ? 1 : 0) - (p3 > p2 ? 1 : 0);
  return ((r0 * 11 + r1) * 10 + r2) * 9 + r3;
}

function getEdgeTuple4(c: Cubie, baseEdge: number): number {
  let p0 = 0, p1 = 0, p2 = 0, p3 = 0;
  const ep = c.ep;
  for (let i = 0; i < 12; i++) {
    const e = ep[i];
    if (e === baseEdge) p0 = i;
    else if (e === baseEdge + 1) p1 = i;
    else if (e === baseEdge + 2) p2 = i;
    else if (e === baseEdge + 3) p3 = i;
  }
  return encodeTuple4(p0, p1, p2, p3);
}

const TWIST_MOVE = new Uint16Array(2187 * 18);
const FLIP_MOVE = new Uint16Array(2048 * 18);
const SLICE_MOVE = new Uint16Array(495 * 18);
const CP_MOVE = new Uint16Array(40320 * 18);

{
  const a = new Cubie();
  const b = new Cubie();
  for (let t = 0; t < 2187; t++) {
    setTwist(a, t);
    const dst = t * 18;
    for (let m = 0; m < 18; m++) {
      const mcp = MOVE_CUBIES[m].cp, mco = MOVE_CUBIES[m].co;
      let tw = 0;
      for (let i = 0; i < 7; i++) {
        const o = a.co[mcp[i]] + mco[i];
        tw = tw * 3 + (o >= 3 ? o - 3 : o);
      }
      TWIST_MOVE[dst + m] = tw;
    }
  }
  for (let f = 0; f < 2048; f++) {
    setFlip(a, f);
    const dst = f * 18;
    for (let m = 0; m < 18; m++) {
      const mep = MOVE_CUBIES[m].ep, meo = MOVE_CUBIES[m].eo;
      let fl = 0;
      for (let i = 0; i < 11; i++) fl = (fl << 1) | (a.eo[mep[i]] ^ meo[i]);
      FLIP_MOVE[dst + m] = fl;
    }
  }
  for (let s = 0; s < 495; s++) {
    setSlice(a, s);
    const dst = s * 18;
    for (let m = 0; m < 18; m++) {
      const mep = MOVE_CUBIES[m].ep;
      for (let i = 0; i < 12; i++) b.ep[i] = a.ep[mep[i]];
      SLICE_MOVE[dst + m] = getSlice(b);
    }
  }
  const pSrc = new Uint8Array(8);
  const pDst = new Uint8Array(8);
  for (let cp = 0; cp < 40320; cp++) {
    decodePerm8(cp, pSrc, 0);
    const dst = cp * 18;
    for (let m = 0; m < 18; m++) {
      const mcp = MOVE_CUBIES[m].cp;
      for (let i = 0; i < 8; i++) pDst[i] = pSrc[mcp[i]];
      CP_MOVE[dst + m] = encodePerm8(pDst, 0);
    }
  }
}

// L1 pre-filter: exact twist distance (2.2 KB)
const TWIST_DIST = new Uint8Array(2187).fill(255);
{
  const q = new Uint16Array(2187);
  let head = 0, tail = 0;
  TWIST_DIST[0] = 0;
  q[tail++] = 0;
  while (head < tail) {
    const cur = q[head++];
    const nd = TWIST_DIST[cur] + 1;
    const base = cur * 18;
    for (let m = 0; m < 18; m++) {
      const nxt = TWIST_MOVE[base + m];
      if (TWIST_DIST[nxt] === 255) { TWIST_DIST[nxt] = nd; q[tail++] = nxt; }
    }
  }
}

const CONJ_TWIST = new Uint16Array(2187 * 16);
const CONJ_TWIST_INV = new Uint16Array(2187 * 16);
{
  const a = new Cubie();
  for (let t = 0; t < 2187; t++) {
    setTwist(a, t);
    for (let s = 0; s < 16; s++) {
      const S = SYM_CUBIE[s];
      let tw = 0;
      if (S.ref === 0) {
        for (let i = 0; i < 7; i++) tw = tw * 3 + a.co[S.cp[i]];
      } else {
        for (let i = 0; i < 7; i++) {
          const v = a.co[S.cp[i]];
          tw = tw * 3 + (v === 0 ? 0 : 3 - v);
        }
      }
      CONJ_TWIST[t * 16 + s] = tw;
    }
  }
  for (let t = 0; t < 2187; t++) {
    for (let s = 0; s < 16; s++) {
      CONJ_TWIST_INV[t * 16 + s] = CONJ_TWIST[t * 16 + SYM_INV[s]];
    }
  }
}

// ============================================================================
// 4. Symmetry-Reduced Phase-1 Table + L2 Pre-Filters (SLICE_TWIST & FS_CLASS)
// ============================================================================

// L2/L3 pre-filter: exact (slice, twist) distance (495 * 2187 = 1.03 MB)
const SLICE_TWIST_DIST = new Uint8Array(495 * 2187).fill(255);
{
  const q = new Int32Array(495 * 2187);
  let head = 0, tail = 0;
  SLICE_TWIST_DIST[0] = 0;
  q[tail++] = 0;
  while (head < tail) {
    const code = q[head++];
    const sl = code >>> 12;
    const tw = code & 4095;
    const nd = SLICE_TWIST_DIST[sl * 2187 + tw] + 1;
    const slBase = sl * 18, twBase = tw * 18;
    for (let m = 0; m < 18; m++) {
      const nsl = SLICE_MOVE[slBase + m];
      const ntw = TWIST_MOVE[twBase + m];
      const nxt = nsl * 2187 + ntw;
      if (SLICE_TWIST_DIST[nxt] === 255) { SLICE_TWIST_DIST[nxt] = nd; q[tail++] = (nsl << 12) | ntw; }
    }
  }
}

const RAW_FS_COUNT = 495 * 2048;
const FS_CLASSES = 64430;
const RAW_TO_FS_SYM = new Uint32Array(RAW_FS_COUNT);
const FS_REP_RAW = new Uint32Array(FS_CLASSES);
const FS_SELF_SYM = new Uint16Array(FS_CLASSES);

{
  RAW_TO_FS_SYM.fill(0xffffffff);
  const a = new Cubie();
  const b = new Cubie();
  const conjSlice = new Uint16Array(495 * 16);
  const sliceParityMask = new Uint16Array(495 * 16);
  const symEp: Uint8Array[] = new Array(16);
  const symEoMask = new Uint16Array(16);
  for (let sym = 0; sym < 16; sym++) {
    symEp[sym] = SYM_CUBIE[sym].ep;
    let m = 0;
    for (let i = 0; i < 11; i++) m = (m << 1) | SYM_CUBIE[sym].eo[i];
    symEoMask[sym] = m;
  }
  for (let s = 0; s < 495; s++) {
    setSlice(a, s);
    for (let sym = 0; sym < 16; sym++) {
      const sep = symEp[sym];
      const invEo = SYM_INV_CUBIE[sym].eo;
      let pMask = 0;
      for (let i = 0; i < 12; i++) {
        const piece = a.ep[sep[i]];
        b.ep[i] = piece;
        if (i < 11) pMask = (pMask << 1) | invEo[piece];
      }
      conjSlice[s * 16 + sym] = getSlice(b);
      sliceParityMask[s * 16 + sym] = pMask ^ symEoMask[sym];
    }
  }
  const flipPerm = new Uint16Array(2048 * 16);
  for (let f = 0; f < 2048; f++) {
    setFlip(a, f);
    for (let sym = 0; sym < 16; sym++) {
      const sep = symEp[sym];
      let nf = 0;
      for (let i = 0; i < 11; i++) nf = (nf << 1) | a.eo[sep[i]];
      flipPerm[f * 16 + sym] = nf;
    }
  }
  let clsCount = 0;
  for (let s = 0; s < 495; s++) {
    const csBase = s * 16;
    for (let f = 0; f < 2048; f++) {
      const raw = (s << 11) | f;
      if (RAW_TO_FS_SYM[raw] !== 0xffffffff) continue;
      const cls = clsCount++;
      FS_REP_RAW[cls] = raw;
      const fpBase = f * 16;
      let mask = 0;
      for (let sym = 0; sym < 16; sym++) {
        const raw2 = (conjSlice[csBase + sym] << 11) | (flipPerm[fpBase + sym] ^ sliceParityMask[csBase + sym]);
        if (raw2 === raw) mask |= 1 << sym;
        if (RAW_TO_FS_SYM[raw2] === 0xffffffff) RAW_TO_FS_SYM[raw2] = (cls << 4) | sym;
      }
      FS_SELF_SYM[cls] = mask;
    }
  }
}

const HOME_FS_CLASS = RAW_TO_FS_SYM[0] >>> 4;

const FS_MOVE = new Uint32Array(FS_CLASSES * 18);
for (let u = 0; u < FS_CLASSES; u++) {
  const raw = FS_REP_RAW[u];
  const slBase = (raw >>> 11) * 18;
  const flBase = (raw & 2047) * 18;
  const dstBase = u * 18;
  for (let m = 0; m < 18; m++) {
    FS_MOVE[dstBase + m] = RAW_TO_FS_SYM[(SLICE_MOVE[slBase + m] << 11) | FLIP_MOVE[flBase + m]];
  }
}

// L2 pre-filter: exact fsClass distance (64 KB)
const FS_CLASS_DIST = new Uint8Array(FS_CLASSES).fill(255);
{
  const q = new Int32Array(FS_CLASSES);
  let head = 0, tail = 0;
  FS_CLASS_DIST[HOME_FS_CLASS] = 0;
  q[tail++] = HOME_FS_CLASS;
  while (head < tail) {
    const u = q[head++];
    const nd = FS_CLASS_DIST[u] + 1;
    const base = u * 18;
    for (let m = 0; m < 18; m++) {
      const nu = FS_MOVE[base + m] >>> 4;
      if (FS_CLASS_DIST[nu] === 255) { FS_CLASS_DIST[nu] = nd; q[tail++] = nu; }
    }
  }
}

// Phase-1 packed 4-bit nibble table (~70.5 MB): 0..8 exact from queue BFS; 9/10 cached on demand; 15 means >=9
const P1_STATES = FS_CLASSES * 2187;
const P1_PRUN = new Uint8Array((P1_STATES + 1) >>> 1).fill(0xff);

function setP1Nib(idx: number, val: number): void {
  const b = idx >>> 1;
  if ((idx & 1) === 0) P1_PRUN[b] = (P1_PRUN[b] & 0xf0) | val;
  else P1_PRUN[b] = (P1_PRUN[b] & 0x0f) | (val << 4);
}

{
  const q = new Int32Array(860000);
  let head = 0, tail = 0;
  setP1Nib(HOME_FS_CLASS * 2187, 0);
  q[tail++] = HOME_FS_CLASS << 12;

  for (let depth = 0; depth <= 7; depth++) {
    const levelEnd = tail;
    const nd = depth + 1;
    const ndHi = nd << 4;
    const enqueue = nd <= 7;
    while (head < levelEnd) {
      const code = q[head++];
      const u = code >>> 12;
      const t = code & 4095;
      const fsBase = u * 18, twBase = t * 18;
      for (let m = 0; m < 18; m++) {
        const packed = FS_MOVE[fsBase + m];
        const nu = packed >>> 4;
        const nt = CONJ_TWIST_INV[TWIST_MOVE[twBase + m] * 16 + (packed & 15)];
        const nIdx = nu * 2187 + nt;
        const nb = nIdx >>> 1;
        const nByte = P1_PRUN[nb];
        if ((nIdx & 1) === 0) {
          if ((nByte & 0x0f) !== 15) continue;
          P1_PRUN[nb] = (nByte & 0xf0) | nd;
        } else {
          if ((nByte & 0xf0) !== 0xf0) continue;
          P1_PRUN[nb] = (nByte & 0x0f) | ndHi;
        }
        if (enqueue) q[tail++] = (nu << 12) | nt;
        const selfMask = FS_SELF_SYM[nu];
        if (selfMask !== 1) {
          const nuBase = nu * 2187, ntBase = nt * 16;
          for (let s = 1; s < 16; s++) {
            if ((selfMask & (1 << s)) !== 0) {
              const st = CONJ_TWIST[ntBase + s];
              const sIdx = nuBase + st;
              const sb = sIdx >>> 1;
              const sByte = P1_PRUN[sb];
              if ((sIdx & 1) === 0) {
                if ((sByte & 0x0f) === 15) { P1_PRUN[sb] = (sByte & 0xf0) | nd; if (enqueue) q[tail++] = (nu << 12) | st; }
              } else if ((sByte & 0xf0) === 0xf0) {
                P1_PRUN[sb] = (sByte & 0x0f) | ndHi; if (enqueue) q[tail++] = (nu << 12) | st;
              }
            }
          }
        }
      }
    }
  }
}

function p1ExactDist(u: number, ct: number): number {
  const idx = u * 2187 + ct;
  const byte = P1_PRUN[idx >>> 1];
  const v = (idx & 1) === 0 ? (byte & 0x0f) : (byte >>> 4);
  if (v <= 10) return v;
  const fsBase = u * 18, twBase = ct * 18;
  for (let m = 0; m < 18; m++) {
    const packed = FS_MOVE[fsBase + m];
    const nu = packed >>> 4;
    const nt = CONJ_TWIST_INV[TWIST_MOVE[twBase + m] * 16 + (packed & 15)];
    const nIdx = nu * 2187 + nt;
    const nb = P1_PRUN[nIdx >>> 1];
    if (((nIdx & 1) === 0 ? (nb & 0x0f) : (nb >>> 4)) === 8) {
      setP1Nib(idx, 9);
      return 9;
    }
  }
  setP1Nib(idx, 10);
  return 10;
}

// ============================================================================
// 5. Fast 48-Symmetry Corner Distance Table (984 x 2,187 = 2.15 MB)
// ============================================================================

const HI_ADD81 = new Uint16Array(27 * 27);
const LO_ADD = new Uint8Array(81 * 81);
{
  for (let a = 0; a < 27; a++) {
    const a2 = a % 3, a1 = ((a / 3) | 0) % 3, a0 = (a / 9) | 0;
    for (let b = 0; b < 27; b++) {
      const b2 = b % 3, b1 = ((b / 3) | 0) % 3, b0 = (b / 9) | 0;
      HI_ADD81[a * 27 + b] = (((a0 + b0) % 3) * 9 + ((a1 + b1) % 3) * 3 + ((a2 + b2) % 3)) * 81;
    }
  }
  for (let a = 0; a < 81; a++) {
    const a3 = a % 3, a2 = ((a / 3) | 0) % 3, a1 = ((a / 9) | 0) % 3, a0 = (a / 27) | 0;
    for (let b = 0; b < 81; b++) {
      const b3 = b % 3, b2 = ((b / 3) | 0) % 3, b1 = ((b / 9) | 0) % 3, b0 = (b / 27) | 0;
      LO_ADD[a * 81 + b] = ((a0 + b0) % 3) * 27 + ((a1 + b1) % 3) * 9 + ((a2 + b2) % 3) * 3 + ((a3 + b3) % 3);
    }
  }
}

const ORD_PACK = new Uint16Array(48 * 2187);
{
  const c = new Cubie();
  for (let t = 0; t < 2187; t++) {
    setTwist(c, t);
    for (let s = 0; s < 48; s++) {
      const S = SYM_CUBIE[s];
      let res = 0;
      if (S.ref === 0) {
        for (let i = 0; i < 7; i++) res = res * 3 + c.co[S.cp[i]];
      } else {
        for (let i = 0; i < 7; i++) {
          const v = c.co[S.cp[i]];
          res = res * 3 + (v === 0 ? 0 : 3 - v);
        }
      }
      ORD_PACK[s * 2187 + t] = (((res / 81) | 0) << 7) | (res % 81);
    }
  }
}

const CP_TO_CLASS = new Uint16Array(40320).fill(0xffff);
const CP_TO_SYM = new Uint8Array(40320);
const CP_REP_LIST: number[] = [];
const CP_STAB: Uint8Array[] = [];
const ROT_BASE = new Int32Array(40320);
const ROT_SYM = new Int32Array(40320);
const DELTA_HI27 = new Uint16Array(40320);
const DELTA_LO81 = new Uint16Array(40320);

{
  const a = new Cubie();
  const b = new Cubie();
  const pOut = new Uint8Array(8);
  for (let cp = 0; cp < 40320; cp++) {
    if (CP_TO_CLASS[cp] !== 0xffff) continue;
    decodePerm8(cp, a.cp, 0);
    const cls = CP_REP_LIST.length;
    CP_REP_LIST.push(cp);
    const stab: number[] = [];
    for (let s = 0; s < 48; s++) {
      const siCp = SYM_INV_CUBIE[s].cp, sCp = SYM_CUBIE[s].cp;
      for (let i = 0; i < 8; i++) pOut[i] = siCp[a.cp[sCp[i]]];
      const cp2 = encodePerm8(pOut, 0);
      if (cp2 === cp) stab.push(s);
      if (CP_TO_CLASS[cp2] === 0xffff) { CP_TO_CLASS[cp2] = cls; CP_TO_SYM[cp2] = SYM_INV[s]; }
    }
    CP_STAB.push(Uint8Array.from(stab));
  }
  for (let cp = 0; cp < 40320; cp++) {
    decodePerm8(cp, a.cp, 0);
    a.co.fill(0);
    const cls = CP_TO_CLASS[cp], s = CP_TO_SYM[cp];
    conjCubie(a, s, b);
    const delta = getTwist(b);
    ROT_BASE[cp] = cls * 2187;
    ROT_SYM[cp] = s * 2187;
    DELTA_HI27[cp] = ((delta / 81) | 0) * 27;
    DELTA_LO81[cp] = (delta % 81) * 81;
  }
}

const CP_CLASSES = CP_REP_LIST.length;
const CP_REP = Uint16Array.from(CP_REP_LIST);

const STAB_DELTA_HI27: Uint16Array[] = new Array(CP_CLASSES);
const STAB_DELTA_LO81: Uint16Array[] = new Array(CP_CLASSES);
{
  const a = new Cubie();
  const b = new Cubie();
  for (let cls = 0; cls < CP_CLASSES; cls++) {
    const stab = CP_STAB[cls];
    const dHi = new Uint16Array(stab.length);
    const dLo = new Uint16Array(stab.length);
    decodePerm8(CP_REP[cls], a.cp, 0);
    a.co.fill(0);
    for (let k = 0; k < stab.length; k++) {
      conjCubie(a, stab[k], b);
      const dt = getTwist(b);
      dHi[k] = ((dt / 81) | 0) * 27;
      dLo[k] = (dt % 81) * 81;
    }
    STAB_DELTA_HI27[cls] = dHi;
    STAB_DELTA_LO81[cls] = dLo;
  }
}

const CORNER_PRUN = new Uint8Array(CP_CLASSES * 2187).fill(255);
{
  const q = new Int32Array(700000);
  let head = 0, tail = 0;
  const startIdx = ROT_BASE[0];
  CORNER_PRUN[startIdx] = 0;
  q[tail++] = startIdx;

  for (let depth = 0; depth <= 8; depth++) {
    const levelEnd = tail;
    const nd = depth + 1;
    const enqueue = nd <= 8;
    while (head < levelEnd) {
      const idx = q[head++];
      const cls = (idx / 2187) | 0;
      const ct = idx - cls * 2187;
      const cpBase = CP_REP[cls] * 18, twBase = ct * 18;
      for (let m = 0; m < 18; m++) {
        const ncp = CP_MOVE[cpBase + m];
        const ntw = TWIST_MOVE[twBase + m];
        const p = ORD_PACK[ROT_SYM[ncp] + ntw];
        const nct = HI_ADD81[DELTA_HI27[ncp] + (p >>> 7)] + LO_ADD[DELTA_LO81[ncp] + (p & 127)];
        const nBase = ROT_BASE[ncp];
        const nIdx = nBase + nct;
        if (CORNER_PRUN[nIdx] === 255) {
          CORNER_PRUN[nIdx] = nd;
          if (enqueue) q[tail++] = nIdx;
          const nCls = CP_TO_CLASS[ncp];
          const stab = CP_STAB[nCls];
          if (stab.length > 1) {
            const dHi = STAB_DELTA_HI27[nCls], dLo = STAB_DELTA_LO81[nCls];
            for (let k = 1; k < stab.length; k++) {
              const ps = ORD_PACK[stab[k] * 2187 + nct];
              const sct = HI_ADD81[dHi[k] + (ps >>> 7)] + LO_ADD[dLo[k] + (ps & 127)];
              const sIdx = nBase + sct;
              if (CORNER_PRUN[sIdx] === 255) {
                CORNER_PRUN[sIdx] = nd;
                if (enqueue) q[tail++] = sIdx;
              }
            }
          }
        }
      }
    }
  }

  for (let cls = 0; cls < CP_CLASSES; cls++) {
    const base = cls * 2187, cpBase = CP_REP[cls] * 18;
    for (let ct = 0; ct < 2187; ct++) {
      if (CORNER_PRUN[base + ct] !== 255) continue;
      const twBase = ct * 18;
      let is10 = false;
      for (let m = 0; m < 18; m++) {
        const ncp = CP_MOVE[cpBase + m], ntw = TWIST_MOVE[twBase + m];
        const p = ORD_PACK[ROT_SYM[ncp] + ntw];
        const nct = HI_ADD81[DELTA_HI27[ncp] + (p >>> 7)] + LO_ADD[DELTA_LO81[ncp] + (p & 127)];
        if (CORNER_PRUN[ROT_BASE[ncp] + nct] === 9) { is10 = true; break; }
      }
      CORNER_PRUN[base + ct] = is10 ? 10 : 11;
    }
  }
}

function cornerDist(cp: number, rawTwist: number): number {
  const p = ORD_PACK[ROT_SYM[cp] + rawTwist];
  const ct = HI_ADD81[DELTA_HI27[cp] + (p >>> 7)] + LO_ADD[DELTA_LO81[cp] + (p & 127)];
  return CORNER_PRUN[ROT_BASE[cp] + ct];
}

// ============================================================================
// 6. Phase-2 Tables, Zero-Multiply Boundary (perm4Move) & Twin-Tail Left Maps
// ============================================================================

const CP_MOVE2 = new Uint16Array(40320 * 10);
const EP_MOVE2 = new Uint16Array(40320 * 10);
const SP_MOVE2 = new Uint8Array(24 * 10);

const LEFT_CP = new Uint16Array(4 * 40320);
const LEFT_EP = new Uint16Array(4 * 40320);
const LEFT_SP = new Uint8Array(4 * 24);

{
  for (let cp = 0; cp < 40320; cp++) {
    const src = cp * 18, dst = cp * 10;
    for (let k = 0; k < 10; k++) CP_MOVE2[dst + k] = CP_MOVE[src + G1_MOVES[k]];
  }
  const pSrc = new Uint8Array(8), pDst = new Uint8Array(8);
  const g1Ep: Uint8Array[] = new Array(10);
  for (let k = 0; k < 10; k++) g1Ep[k] = MOVE_CUBIES[G1_MOVES[k]].ep;
  const twinCp: Uint8Array[] = new Array(4), twinEp: Uint8Array[] = new Array(4);
  for (let g = 0; g < 4; g++) {
    twinCp[g] = MOVE_CUBIES[TWIN_G1_MOVES[g]].cp;
    twinEp[g] = MOVE_CUBIES[TWIN_G1_MOVES[g]].ep;
  }

  for (let perm = 0; perm < 40320; perm++) {
    decodePerm8(perm, pSrc, 0);
    const dst = perm * 10;
    for (let k = 0; k < 10; k++) {
      const ep = g1Ep[k];
      for (let i = 0; i < 8; i++) pDst[i] = pSrc[ep[i]];
      EP_MOVE2[dst + k] = encodePerm8(pDst, 0);
    }
    for (let g = 0; g < 4; g++) {
      const tcp = twinCp[g];
      for (let i = 0; i < 8; i++) pDst[i] = tcp[pSrc[i]];
      LEFT_CP[g * 40320 + perm] = encodePerm8(pDst, 0);
      const tep = twinEp[g];
      for (let i = 0; i < 8; i++) pDst[i] = tep[pSrc[i]];
      LEFT_EP[g * 40320 + perm] = encodePerm8(pDst, 0);
    }
  }

  const perms4: number[][] = new Array(24);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) if (j !== i)
      for (let k = 0; k < 4; k++) if (k !== i && k !== j)
        for (let l = 0; l < 4; l++) if (l !== i && l !== j && l !== k) {
          perms4[encodePerm4(i, j, k, l)] = [i, j, k, l];
        }
  for (let sp = 0; sp < 24; sp++) {
    const p = perms4[sp];
    for (let k = 0; k < 10; k++) {
      const ep = g1Ep[k];
      SP_MOVE2[sp * 10 + k] = encodePerm4(p[ep[8] - 8], p[ep[9] - 8], p[ep[10] - 8], p[ep[11] - 8]);
    }
    for (let g = 0; g < 4; g++) {
      const tep = twinEp[g];
      LEFT_SP[g * 24 + sp] = encodePerm4(
        tep[8 + p[0]] - 8, tep[8 + p[1]] - 8, tep[8 + p[2]] - 8, tep[8 + p[3]] - 8,
      );
    }
  }
}

const DIST_CS = new Uint8Array(40320 * 24).fill(255);
const DIST_ES = new Uint8Array(40320 * 24).fill(255);
{
  const q = new Int32Array(40320 * 24);
  let head = 0, tail = 0;
  DIST_CS[0] = 0;
  q[tail++] = 0;
  while (head < tail) {
    const code = q[head++];
    const cp = code >>> 5, sp = code & 31;
    const nd = DIST_CS[cp * 24 + sp] + 1;
    const cBase = cp * 10, sBase = sp * 10;
    for (let k = 0; k < 10; k++) {
      const ncp = CP_MOVE2[cBase + k], nsp = SP_MOVE2[sBase + k];
      const nxt = ncp * 24 + nsp;
      if (DIST_CS[nxt] === 255) { DIST_CS[nxt] = nd; q[tail++] = (ncp << 5) | nsp; }
    }
  }
  head = 0; tail = 0;
  DIST_ES[0] = 0;
  q[tail++] = 0;
  while (head < tail) {
    const code = q[head++];
    const ep = code >>> 5, sp = code & 31;
    const nd = DIST_ES[ep * 24 + sp] + 1;
    const eBase = ep * 10, sBase = sp * 10;
    for (let k = 0; k < 10; k++) {
      const nep = EP_MOVE2[eBase + k], nsp = SP_MOVE2[sBase + k];
      const nxt = nep * 24 + nsp;
      if (DIST_ES[nxt] === 255) { DIST_ES[nxt] = nd; q[tail++] = (nep << 5) | nsp; }
    }
  }
}

const MIN_CORNER_G1 = new Uint8Array(40320);
for (let cp = 0; cp < 40320; cp++) {
  let mn = 255;
  const base = cp * 24;
  for (let sp = 0; sp < 24; sp++) if (DIST_CS[base + sp] < mn) mn = DIST_CS[base + sp];
  MIN_CORNER_G1[cp] = mn;
}

const MAX_APPROACH_B = 9;
const CORNER_APPROACH: Uint8Array[] = new Array(MAX_APPROACH_B + 1);
const CORNER_APPROACH_MAX = new Uint8Array(MAX_APPROACH_B + 1);
{
  const q = new Uint16Array(40320);
  for (let maxB = 0; maxB <= MAX_APPROACH_B; maxB++) {
    const arr = new Uint8Array(40320).fill(255);
    let head = 0, tail = 0;
    for (let cp = 0; cp < 40320; cp++) if (MIN_CORNER_G1[cp] <= maxB) { arr[cp] = 0; q[tail++] = cp; }
    while (head < tail) {
      const cur = q[head++];
      const nd = arr[cur] + 1;
      const base = cur * 18;
      for (let m = 0; m < 18; m++) {
        const nxt = CP_MOVE[base + m];
        if (arr[nxt] === 255) { arr[nxt] = nd; q[tail++] = nxt; }
      }
    }
    let mx = 0;
    for (let cp = 0; cp < 40320; cp++) if (arr[cp] > mx) mx = arr[cp];
    CORNER_APPROACH_MAX[maxB] = mx;
    CORNER_APPROACH[maxB] = arr;
  }
}

// Shared ordered 4-edge tuple move table (11,880 x 18 = 427 KB)
const PERM4_MOVE = new Uint16Array(11880 * 18);
const S4_TO_SLICE_PERM = new Int8Array(11880).fill(-1);
const U4_TO_IDX = new Int16Array(11880).fill(-1);
const D4_TO_REL_RANK = new Int8Array(11880).fill(-1);
const MERGE_UD = new Uint16Array(1680 * 24);

{
  const invEdgeMap = new Uint8Array(18 * 12);
  const tmpInv = new Cubie();
  for (let m = 0; m < 18; m++) {
    invCubie(MOVE_CUBIES[m], tmpInv);
    for (let p = 0; p < 12; p++) invEdgeMap[m * 12 + p] = tmpInv.ep[p];
  }
  const uTupleSlots: number[][] = new Array(1680);
  let uCount = 0;
  for (let p0 = 0; p0 < 12; p0++) {
    for (let p1 = 0; p1 < 12; p1++) if (p1 !== p0) {
      for (let p2 = 0; p2 < 12; p2++) if (p2 !== p0 && p2 !== p1) {
        for (let p3 = 0; p3 < 12; p3++) if (p3 !== p0 && p3 !== p1 && p3 !== p2) {
          const idx = encodeTuple4(p0, p1, p2, p3);
          const dst = idx * 18;
          for (let m = 0; m < 18; m++) {
            const mb = m * 12;
            PERM4_MOVE[dst + m] = encodeTuple4(
              invEdgeMap[mb + p0], invEdgeMap[mb + p1],
              invEdgeMap[mb + p2], invEdgeMap[mb + p3],
            );
          }
          if (p0 >= 8 && p1 >= 8 && p2 >= 8 && p3 >= 8) {
            const ep = [0, 0, 0, 0];
            ep[p0 - 8] = 0; ep[p1 - 8] = 1; ep[p2 - 8] = 2; ep[p3 - 8] = 3;
            S4_TO_SLICE_PERM[idx] = encodePerm4(ep[0], ep[1], ep[2], ep[3]);
          }
          if (p0 < 8 && p1 < 8 && p2 < 8 && p3 < 8) {
            U4_TO_IDX[idx] = uCount;
            uTupleSlots[uCount++] = [p0, p1, p2, p3];
            const r0 = (p0 > p1 ? 1 : 0) + (p0 > p2 ? 1 : 0) + (p0 > p3 ? 1 : 0);
            const r1 = (p1 > p0 ? 1 : 0) + (p1 > p2 ? 1 : 0) + (p1 > p3 ? 1 : 0);
            const r2 = (p2 > p0 ? 1 : 0) + (p2 > p1 ? 1 : 0) + (p2 > p3 ? 1 : 0);
            D4_TO_REL_RANK[idx] = encodePerm4(r0, r1, r2, 6 - r0 - r1 - r2);
          }
        }
      }
    }
  }
  const relPerms: number[][] = new Array(24);
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++) if (b !== a)
      for (let c = 0; c < 4; c++) if (c !== a && c !== b)
        for (let d = 0; d < 4; d++) if (d !== a && d !== b && d !== c) {
          relPerms[encodePerm4(a, b, c, d)] = [a, b, c, d];
        }
  const ep8 = new Uint8Array(8), used = new Uint8Array(8), empty = [0, 0, 0, 0];
  for (let ui = 0; ui < 1680; ui++) {
    const u = uTupleSlots[ui];
    used.fill(0);
    used[u[0]] = 1; used[u[1]] = 1; used[u[2]] = 1; used[u[3]] = 1;
    let ec = 0;
    for (let s = 0; s < 8; s++) if (used[s] === 0) empty[ec++] = s;
    ep8[u[0]] = 0; ep8[u[1]] = 1; ep8[u[2]] = 2; ep8[u[3]] = 3;
    const base = ui * 24;
    for (let r = 0; r < 24; r++) {
      const rp = relPerms[r];
      ep8[empty[rp[0]]] = 4; ep8[empty[rp[1]]] = 5;
      ep8[empty[rp[2]]] = 6; ep8[empty[rp[3]]] = 7;
      MERGE_UD[base + r] = encodePerm8(ep8, 0);
    }
  }
}

const NEXT_MOVES_P1: Uint8Array[] = new Array(7);
const NEXT_MOVES_P1_END: Uint8Array[] = new Array(7);
for (let lf = 0; lf <= 6; lf++) {
  const all: number[] = [], endOnly: number[] = [];
  for (let m = 0; m < 18; m++) {
    const f = (m / 3) | 0;
    if (lf < 6 && (f === lf || f === lf - 3)) continue;
    all.push(m);
    if (IS_G1_MOVE[m] === 0) endOnly.push(m);
  }
  NEXT_MOVES_P1[lf] = Uint8Array.from(all);
  NEXT_MOVES_P1_END[lf] = Uint8Array.from(endOnly);
}

const G1_FACE = new Uint8Array(10);
for (let k = 0; k < 10; k++) G1_FACE[k] = (G1_MOVES[k] / 3) | 0;

const NEXT_MOVES_P2: Uint8Array[] = new Array(13);
for (let lf = 0; lf < 6; lf++) {
  const inner: number[] = [], first: number[] = [];
  for (let k = 0; k < 10; k++) {
    const f = G1_FACE[k];
    if (f !== lf) first.push(k);
    if (f !== lf && f !== lf - 3) inner.push(k);
  }
  NEXT_MOVES_P2[lf] = Uint8Array.from(inner);
  NEXT_MOVES_P2[6 + lf] = Uint8Array.from(first);
}
NEXT_MOVES_P2[12] = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

// ============================================================================
// 7. Global Work-Accurate Deterministic Node Counter & Phase-2 IDA* + Exact TT
// ============================================================================

let gNodes = 0;
let gNodeLimit = 0;

const TT_SIZE = 1 << 18;
const TT_MASK = TT_SIZE - 1;
const TT_KEY_LO = new Uint32Array(TT_SIZE);
const TT_VAL = new Uint16Array(TT_SIZE);

const p2Path = new Uint8Array(24);
let p2PathLen = 0;

function p2Dfs(cp: number, ep: number, sp: number, remain: number, lfSlot: number, depth: number): boolean {
  if (gNodes >= gNodeLimit) return false;
  gNodes++;

  const moves = NEXT_MOVES_P2[lfSlot];
  const nMoves = moves.length;

  if (remain === 1) {
    const sBase = sp * 10, cBase = cp * 10, eBase = ep * 10;
    for (let i = 0; i < nMoves; i++) {
      const k = moves[i];
      if (SP_MOVE2[sBase + k] !== 0) continue;
      if (CP_MOVE2[cBase + k] === 0 && EP_MOVE2[eBase + k] === 0) {
        p2Path[depth] = G1_MOVES[k];
        p2PathLen = depth + 1;
        return true;
      }
    }
    return false;
  }

  let ttIdx = -1, ttKeyLo = 0, ttTag = 0;
  if (remain >= 3 && (lfSlot < 6 || lfSlot === 12)) {
    const lfTag = lfSlot === 12 ? 6 : lfSlot;
    ttKeyLo = ((cp << 16) | ep) >>> 0;
    ttTag = sp * 7 + lfTag + 1;
    ttIdx = ((Math.imul(cp, 2654435761) ^ Math.imul(ep, 2246822519) ^ Math.imul(sp * 7 + lfTag, 3266489917)) >>> 14) & TT_MASK;
    if (TT_KEY_LO[ttIdx] === ttKeyLo) {
      const packed = TT_VAL[ttIdx];
      if ((packed >>> 8) === ttTag && (packed & 0xff) > remain) return false;
    }
  }

  const goal = remain - 1;
  const sBase = sp * 10, cBase = cp * 10, eBase = ep * 10;

  for (let i = 0; i < nMoves; i++) {
    const k = moves[i];
    const ns = SP_MOVE2[sBase + k];
    const nc = CP_MOVE2[cBase + k];
    if (DIST_CS[nc * 24 + ns] > goal) continue;
    const ne = EP_MOVE2[eBase + k];
    if (DIST_ES[ne * 24 + ns] > goal) continue;
    p2Path[depth] = G1_MOVES[k];
    if (p2Dfs(nc, ne, ns, goal, G1_FACE[k], depth + 1)) return true;
    if (gNodes >= gNodeLimit) return false;
  }

  if (ttIdx >= 0 && gNodes < gNodeLimit) {
    TT_KEY_LO[ttIdx] = ttKeyLo;
    TT_VAL[ttIdx] = (ttTag << 8) | (remain + 1);
  }
  return false;
}

function solvePhase2(cp: number, ep: number, sp: number, maxLen: number, prevP1Face: number): number {
  const h1 = DIST_CS[cp * 24 + sp];
  if (h1 > maxLen) return -1;
  const h2 = DIST_ES[ep * 24 + sp];
  const h = h1 > h2 ? h1 : h2;
  if (h > maxLen) return -1;
  if (h === 0) { p2PathLen = 0; return 0; }
  const lfSlot = prevP1Face < 6 ? 6 + prevP1Face : 12;
  for (let bound = h; bound <= maxLen; bound++) {
    if (p2Dfs(cp, ep, sp, bound, lfSlot, 0)) return p2PathLen;
    if (gNodes >= gNodeLimit) return -1;
  }
  return -1;
}

// ============================================================================
// 8. Right-Coset Tail Catalog (Lengths 0..5, Canonical {R,F,L,B} + Free Twins)
// ============================================================================

interface TailGroup {
  count: number;
  cp: Uint16Array;
  twist: Uint16Array;
  flip: Uint16Array;
  slice: Uint16Array;
  len: Uint8Array;
  firstG1: Uint8Array;
  hasMulti: Uint8Array;
  parent: Int32Array;
  move: Uint8Array;
  extraHead: Int32Array;
  extraNext: number[];
  extraParent: number[];
  extraMove: number[];
  lenStart: Int32Array;
  twOff4: Int32Array;
  twSlice4: Uint16Array;
  twFlip4: Uint16Array;
  twId4: Int32Array;
  twOff5: Int32Array;
  twSlice5: Uint16Array;
  twFlip5: Uint16Array;
  twId5: Int32Array;
}

function buildTailCatalog(): TailGroup {
  const maxLen = 5;
  const cap = 100000;
  const cpArr = new Uint16Array(cap);
  const twist = new Uint16Array(cap);
  const flip = new Uint16Array(cap);
  const slice = new Uint16Array(cap);
  const len = new Uint8Array(cap);
  const firstG1 = new Uint8Array(cap);
  const hasMulti = new Uint8Array(cap);
  const parent = new Int32Array(cap);
  const move = new Uint8Array(cap);
  const lastFace = new Uint8Array(cap);
  const extraHead = new Int32Array(cap).fill(-1);
  const extraNext: number[] = [];
  const extraParent: number[] = [];
  const extraMove: number[] = [];

  const hSize = 1 << 19;
  const hMask = hSize - 1;
  const hFs = new Int32Array(hSize).fill(-1);
  const hTw = new Uint16Array(hSize);
  const hId = new Int32Array(hSize);

  const lenStart = new Int32Array(maxLen + 2);
  cpArr[0] = 0; twist[0] = 0; flip[0] = 0; slice[0] = 0; len[0] = 0; firstG1[0] = 255;
  parent[0] = -1; move[0] = 255; lastFace[0] = 6;
  hFs[0] = 0; hTw[0] = 0; hId[0] = 0;
  let count = 1;
  lenStart[0] = 0;
  lenStart[1] = 1;

  for (let d = 1; d <= maxLen; d++) {
    const pStart = lenStart[d - 1], pEnd = lenStart[d];
    for (let pid = pStart; pid < pEnd; pid++) {
      const pCpBase = cpArr[pid] * 18;
      const pTwBase = twist[pid] * 18;
      const pFlBase = flip[pid] * 18;
      const pSlBase = slice[pid] * 18;
      const moves = d === 1 ? BASE_NON_G1_MOVES : NEXT_MOVES_P1[lastFace[pid]];
      for (let mi = 0; mi < moves.length; mi++) {
        const m = moves[mi];
        const nt = TWIST_MOVE[pTwBase + m];
        const nf = FLIP_MOVE[pFlBase + m];
        const ns = SLICE_MOVE[pSlBase + m];
        const fs = (ns << 11) | nf;
        let slot = (Math.imul(fs, 2654435761) ^ Math.imul(nt, 2246822519)) & hMask;
        let found = -1;
        while (hFs[slot] !== -1) {
          if (hFs[slot] === fs && hTw[slot] === nt) { found = hId[slot]; break; }
          slot = (slot + 1) & hMask;
        }
        if (found === -1) {
          const id = count++;
          cpArr[id] = CP_MOVE[pCpBase + m];
          twist[id] = nt; flip[id] = nf; slice[id] = ns;
          len[id] = d;
          firstG1[id] = d === 1 ? mi : firstG1[pid];
          hasMulti[id] = hasMulti[pid];
          parent[id] = pid; move[id] = m; lastFace[id] = (m / 3) | 0;
          hFs[slot] = fs; hTw[slot] = nt; hId[slot] = id;
        } else if (len[found] === d) {
          hasMulti[found] = 1;
          const eIdx = extraParent.length;
          extraParent.push(pid);
          extraMove.push(m);
          extraNext.push(extraHead[found]);
          extraHead[found] = eIdx;
        }
      }
    }
    lenStart[d + 1] = count;
  }

  const buildBuckets = (targetLen: number): { off: Int32Array; sl: Uint16Array; fl: Uint16Array; id: Int32Array } => {
    const off = new Int32Array(2188);
    const s0 = lenStart[targetLen], s1 = lenStart[targetLen + 1];
    const n = s1 - s0;
    for (let i = s0; i < s1; i++) off[twist[i] + 1]++;
    for (let t = 0; t < 2187; t++) off[t + 1] += off[t];
    const cur = off.slice();
    const sl = new Uint16Array(n), fl = new Uint16Array(n), id = new Int32Array(n);
    for (let i = s0; i < s1; i++) {
      const pos = cur[twist[i]]++;
      sl[pos] = slice[i]; fl[pos] = flip[i]; id[pos] = i;
    }
    return { off, sl, fl, id };
  };

  const b4 = buildBuckets(4);
  const b5 = buildBuckets(5);

  return {
    count,
    cp: cpArr.subarray(0, count),
    twist: twist.subarray(0, count),
    flip: flip.subarray(0, count),
    slice: slice.subarray(0, count),
    len: len.subarray(0, count),
    firstG1: firstG1.subarray(0, count),
    hasMulti: hasMulti.subarray(0, count),
    parent: parent.subarray(0, count),
    move: move.subarray(0, count),
    extraHead: extraHead.subarray(0, count),
    extraNext, extraParent, extraMove, lenStart,
    twOff4: b4.off, twSlice4: b4.sl, twFlip4: b4.fl, twId4: b4.id,
    twOff5: b5.off, twSlice5: b5.sl, twFlip5: b5.fl, twId5: b5.id,
  };
}

function extractCosetTails(cat: TailGroup, cid: number): number[][] {
  const d = cat.len[cid];
  if (d === 0) return [[]];
  const res: number[][] = [];
  const addFrom = (pid: number, m: number): void => {
    const pTails = extractCosetTails(cat, pid);
    const f = (m / 3) | 0;
    for (let i = 0; i < pTails.length; i++) {
      const pt = pTails[i];
      if (pt.length > 0 && (((pt[pt.length - 1] / 3) | 0) === f)) continue;
      const nxt = pt.slice();
      nxt.push(m);
      res.push(nxt);
    }
  };
  addFrom(cat.parent[cid], cat.move[cid]);
  let e = cat.extraHead[cid];
  while (e !== -1) {
    addFrom(cat.extraParent[e], cat.extraMove[e]);
    e = cat.extraNext[e];
  }
  return res;
}

// ============================================================================
// 9. Oriented Roots & Fast Left-Multiply Coordinate Maps (cp, twist, flip, slice)
// ============================================================================

interface OrientedRoot {
  axis: number;
  inverted: boolean;
  cube: Cubie;
  cpMap: Uint16Array;
  twistMap: Uint16Array;
  flipMap: Uint16Array;
  sliceMap: Uint16Array;
}

function buildOrientedRoots(orig: Cubie): OrientedRoot[] {
  const origInv = new Cubie();
  invCubie(orig, origInv);
  const roots: OrientedRoot[] = [];
  const tmpA = new Cubie();
  const tmpB = new Cubie();
  const pSrc = new Uint8Array(8), pDst = new Uint8Array(8);

  for (let axis = 0; axis < 3; axis++) {
    const axSym = axis * 16;
    for (let invFlag = 0; invFlag < 2; invFlag++) {
      const base = invFlag === 0 ? orig : origInv;
      const rc = new Cubie();
      conjCubie(base, axSym, rc);

      const cpMap = new Uint16Array(40320);
      const rcCp = rc.cp, rcCo = rc.co, rcEp = rc.ep, rcEo = rc.eo;
      for (let cp = 0; cp < 40320; cp++) {
        decodePerm8(cp, pSrc, 0);
        for (let i = 0; i < 8; i++) pDst[i] = pSrc[rcCp[i]];
        cpMap[cp] = encodePerm8(pDst, 0);
      }

      const twistMap = new Uint16Array(2187);
      for (let t = 0; t < 2187; t++) {
        setTwist(tmpA, t);
        let tw = 0;
        for (let i = 0; i < 7; i++) {
          const o = tmpA.co[rcCp[i]] + rcCo[i];
          tw = tw * 3 + (o >= 3 ? o - 3 : o);
        }
        twistMap[t] = tw;
      }

      const flipMap = new Uint16Array(2048);
      for (let f = 0; f < 2048; f++) {
        setFlip(tmpA, f);
        let fl = 0;
        for (let i = 0; i < 11; i++) fl = (fl << 1) | (tmpA.eo[rcEp[i]] ^ rcEo[i]);
        flipMap[f] = fl;
      }

      const sliceMap = new Uint16Array(495);
      for (let s = 0; s < 495; s++) {
        setSlice(tmpA, s);
        for (let i = 0; i < 12; i++) tmpB.ep[i] = tmpA.ep[rcEp[i]];
        sliceMap[s] = getSlice(tmpB);
      }

      roots.push({ axis, inverted: invFlag === 1, cube: rc, cpMap, twistMap, flipMap, sliceMap });
    }
  }
  return roots;
}

function unorientSolution(moves: number[], axis: number, inverted: boolean): number[] {
  const unSym = SYM_INV[axis * 16];
  const mapped = new Array<number>(moves.length);
  const base = unSym * 18;
  for (let i = 0; i < moves.length; i++) mapped[i] = SYM_MOVE[base + moves[i]];
  return simplifyMoves(inverted ? invertMoves(mapped) : mapped);
}

// ============================================================================
// 10. Zero-Multiply Coset Phase-1 Engine (Dual-CP Zero-Slack + Lazy Start Edges)
// ============================================================================

const p1Moves = new Uint8Array(20);
const s4Stack = new Uint16Array(20);
const u4Stack = new Uint16Array(20);
const d4Stack = new Uint16Array(20);
let s4Valid = 0;
let udValid = 0;

const TAIL_SCRATCH_A = new Cubie();
const TAIL_SCRATCH_B = new Cubie();
const START_CUBE_SCRATCH = new Cubie();
const SINGLE_TAIL_ARR: number[] = [];

let ctxStartReady = false;
let ctxCurRootCube: Cubie = IDENTITY_CUBIE;
let ctxCurTailMoves: number[] = SINGLE_TAIL_ARR;
let ctxTwinG = -1;
let ctxMaxB = 0;
let ctxTailLen = 0;
let ctxP1Depth = 0;
let ctxAlignDist: Uint8Array | null = null;
let ctxAlignMax = 0;
let ctxRootAxis = 0;
let ctxRootInverted = false;
let ctxBestMoves: number[] = [];
let ctxTargetLen = 99;
let ctxStopAtLen = 0;
let ctxOrigCube: Cubie = IDENTITY_CUBIE;

function ensureStartEdges(): void {
  if (ctxStartReady) return;
  ctxStartReady = true;
  const tailMoves = ctxCurTailMoves;
  const tailLen = tailMoves.length;
  if (tailLen > 0) {
    let curC = IDENTITY_CUBIE;
    let dstC = TAIL_SCRATCH_A;
    for (let i = 0; i < tailLen; i++) {
      mulCubie(curC, MOVE_CUBIES[tailMoves[i]], dstC);
      curC = dstC;
      dstC = dstC === TAIL_SCRATCH_A ? TAIL_SCRATCH_B : TAIL_SCRATCH_A;
    }
    mulCubie(curC, ctxCurRootCube, START_CUBE_SCRATCH);
  } else {
    START_CUBE_SCRATCH.copyFrom(ctxCurRootCube);
  }
  s4Stack[0] = getEdgeTuple4(START_CUBE_SCRATCH, 8);
  u4Stack[0] = getEdgeTuple4(START_CUBE_SCRATCH, 0);
  d4Stack[0] = getEdgeTuple4(START_CUBE_SCRATCH, 4);
  s4Valid = 0;
  udValid = 0;
}

function recordCandidate(p1Len: number, p2Len: number, tailMoves: number[], flipFirst: boolean): boolean {
  const combined = new Array<number>(p1Len + p2Len + tailMoves.length);
  let k = 0;
  for (let i = 0; i < p1Len; i++) combined[k++] = p1Moves[i];
  for (let i = 0; i < p2Len; i++) combined[k++] = p2Path[i];
  for (let i = 0; i < tailMoves.length; i++) {
    combined[k++] = (flipFirst && i === 0) ? tailMoves[0] + 2 : tailMoves[i];
  }
  const cand = unorientSolution(combined, ctxRootAxis, ctxRootInverted);
  if (cand.length < ctxBestMoves.length && applyMovesCubie(ctxOrigCube, cand).isSolved()) {
    ctxBestMoves = cand;
    ctxTargetLen = cand.length - 1;
    ctxMaxB = ctxTargetLen - ctxTailLen - ctxP1Depth;
    ctxAlignDist = ctxMaxB >= 0 && ctxMaxB <= MAX_APPROACH_B ? CORNER_APPROACH[ctxMaxB] : null;
    ctxAlignMax = ctxAlignDist !== null ? CORNER_APPROACH_MAX[ctxMaxB] : 0;
    return ctxBestMoves.length <= ctxStopAtLen || ctxMaxB < 0;
  }
  return false;
}

function evalG1Boundary(depth: number, cp: number, prevFace: number): boolean {
  if (!ctxStartReady) ensureStartEdges();
  while (s4Valid < depth) {
    s4Stack[s4Valid + 1] = PERM4_MOVE[s4Stack[s4Valid] * 18 + p1Moves[s4Valid]];
    s4Valid++;
  }
  const sp = S4_TO_SLICE_PERM[s4Stack[depth]];
  const ok1 = DIST_CS[cp * 24 + sp] <= ctxMaxB;

  let ok2 = false, cp2 = 0, sp2 = 0;
  const g = ctxTwinG;
  if (g >= 0) {
    cp2 = LEFT_CP[g * 40320 + cp];
    sp2 = LEFT_SP[g * 24 + sp];
    ok2 = DIST_CS[cp2 * 24 + sp2] <= ctxMaxB;
  }
  if (!ok1 && !ok2) return false;

  while (udValid < depth) {
    const mv = p1Moves[udValid];
    u4Stack[udValid + 1] = PERM4_MOVE[u4Stack[udValid] * 18 + mv];
    d4Stack[udValid + 1] = PERM4_MOVE[d4Stack[udValid] * 18 + mv];
    udValid++;
  }
  const ep = MERGE_UD[U4_TO_IDX[u4Stack[depth]] * 24 + D4_TO_REL_RANK[d4Stack[depth]]];

  if (ok1 && DIST_ES[ep * 24 + sp] <= ctxMaxB) {
    const p2Len = solvePhase2(cp, ep, sp, ctxMaxB, prevFace);
    if (p2Len >= 0 && recordCandidate(depth, p2Len, ctxCurTailMoves, false)) return true;
  }
  if (ok2 && ctxMaxB >= 0 && gNodes < gNodeLimit && DIST_CS[cp2 * 24 + sp2] <= ctxMaxB) {
    const ep2 = LEFT_EP[g * 40320 + ep];
    if (DIST_ES[ep2 * 24 + sp2] <= ctxMaxB) {
      const p2Len = solvePhase2(cp2, ep2, sp2, ctxMaxB, prevFace);
      if (p2Len >= 0 && recordCandidate(depth, p2Len, ctxCurTailMoves, true)) return true;
    }
  }
  return false;
}

function p1Dfs(
  u: number,
  sym: number,
  rawTwist: number,
  sl: number,
  cp: number,
  remain: number,
  lastFace: number,
  depth: number,
): boolean {
  if (gNodes >= gNodeLimit) return false;
  gNodes++;

  const fsBase = u * 18;
  const twBase = rawTwist * 18;
  const slBase = sl * 18;
  const symMvBase = sym * 18;
  const cpBase = cp * 18;
  const twinBase = ctxTwinG >= 0 ? ctxTwinG * 40320 : -1;

  // Leaf fast-path (remain === 1, room === 0): avoid 70.5 MB nibble table completely
  if (remain === 1) {
    const moves = NEXT_MOVES_P1_END[lastFace];
    const nMoves = moves.length;
    for (let i = 0; i < nMoves; i++) {
      const m = moves[i];
      if (TWIST_MOVE[twBase + m] !== 0) continue;
      if (SLICE_MOVE[slBase + m] !== 0) continue;
      const q = SYM_MOVE_INV[symMvBase + m];
      if ((FS_MOVE[fsBase + q] >>> 4) !== HOME_FS_CLASS) continue;
      const ncp = CP_MOVE[cpBase + m];
      const align = ctxAlignDist;
      if (align !== null && align[ncp] > 0 && (twinBase < 0 || align[LEFT_CP[twinBase + ncp]] > 0)) continue;
      p1Moves[depth] = m;
      if (s4Valid > depth) s4Valid = depth;
      if (udValid > depth) udValid = depth;
      if (evalG1Boundary(depth + 1, ncp, (m / 3) | 0)) return true;
      if (gNodes >= gNodeLimit) return false;
    }
    return false;
  }

  const room = remain - 1;
  const moves = NEXT_MOVES_P1[lastFace];
  const nMoves = moves.length;

  for (let i = 0; i < nMoves; i++) {
    const m = moves[i];
    const nrt = TWIST_MOVE[twBase + m];
    if (room <= 5 && TWIST_DIST[nrt] > room) continue;

    const nsl = SLICE_MOVE[slBase + m];
    if (room <= 7 && SLICE_TWIST_DIST[nsl * 2187 + nrt] > room) continue;

    const checkAlign = room < ctxAlignMax;
    const cornerMax = room + ctxMaxB;
    const checkCorner = twinBase < 0 ? cornerMax <= 9 : cornerMax <= 8;
    let ncp = -1;
    if (checkAlign || checkCorner) {
      ncp = CP_MOVE[cpBase + m];
      if (checkAlign) {
        const align = ctxAlignDist!;
        if (align[ncp] > room && (twinBase < 0 || align[LEFT_CP[twinBase + ncp]] > room)) continue;
      }
      if (checkCorner && cornerDist(ncp, nrt) > cornerMax) {
        if (twinBase < 0 || cornerDist(LEFT_CP[twinBase + ncp], nrt) > cornerMax) continue;
      }
    }

    const q = SYM_MOVE_INV[symMvBase + m];
    const packed = FS_MOVE[fsBase + q];
    const nu = packed >>> 4;
    if (room <= 7 && FS_CLASS_DIST[nu] > room) continue;

    const nSym = SYM_MULT16[(packed & 15) * 16 + sym];
    if (room <= 8) {
      const idx = nu * 2187 + CONJ_TWIST_INV[nrt * 16 + nSym];
      gNodes++;
      const byte = P1_PRUN[idx >>> 1];
      if (((idx & 1) === 0 ? (byte & 0x0f) : (byte >>> 4)) > room) continue;
    }

    if (ncp < 0) ncp = CP_MOVE[cpBase + m];
    p1Moves[depth] = m;
    if (s4Valid > depth) s4Valid = depth;
    if (udValid > depth) udValid = depth;

    if (p1Dfs(nu, nSym, nrt, nsl, ncp, room, (m / 3) | 0, depth + 1)) return true;
    if (gNodes >= gNodeLimit) return false;
  }
  return false;
}

function searchFastSingleCid(root: OrientedRoot, cat: TailGroup, cid: number, p1Depth: number): boolean {
  const tailLen = cat.len[cid];
  const maxB = ctxTargetLen - tailLen - p1Depth;
  if (maxB < 0 || gNodes >= gNodeLimit) return false;

  const twinG = tailLen === 0 ? -1 : cat.firstG1[cid];
  const startCp = root.cpMap[cat.cp[cid]];
  const rawTwist = root.twistMap[cat.twist[cid]];
  const align = maxB <= MAX_APPROACH_B ? CORNER_APPROACH[maxB] : null;
  const twinBase = twinG >= 0 ? twinG * 40320 : -1;

  if (align !== null && align[startCp] > p1Depth) {
    if (twinBase < 0 || align[LEFT_CP[twinBase + startCp]] > p1Depth) return false;
  }
  if (p1Depth + maxB <= 10 && cornerDist(startCp, rawTwist) > p1Depth + maxB) {
    if (twinBase < 0 || cornerDist(LEFT_CP[twinBase + startCp], rawTwist) > p1Depth + maxB) return false;
  }

  const startSl = root.sliceMap[cat.slice[cid]];
  if (p1Depth <= 7 && SLICE_TWIST_DIST[startSl * 2187 + rawTwist] > p1Depth) return false;
  const fsSym = RAW_TO_FS_SYM[(startSl << 11) | root.flipMap[cat.flip[cid]]];
  const u = fsSym >>> 4;
  if (p1Depth <= 7 && FS_CLASS_DIST[u] > p1Depth) return false;
  const sym = fsSym & 15;
  if (p1Depth <= 8) {
    const idx = u * 2187 + CONJ_TWIST_INV[rawTwist * 16 + sym];
    const b = P1_PRUN[idx >>> 1];
    if (((idx & 1) === 0 ? (b & 0x0f) : (b >>> 4)) > p1Depth) return false;
  }

  SINGLE_TAIL_ARR.length = tailLen;
  if (tailLen > 0) {
    let cur = cid;
    for (let i = tailLen - 1; i >= 0; i--) {
      SINGLE_TAIL_ARR[i] = cat.move[cur];
      cur = cat.parent[cur];
    }
  }

  ctxTwinG = twinG;
  ctxMaxB = maxB;
  ctxTailLen = tailLen;
  ctxP1Depth = p1Depth;
  ctxAlignDist = align;
  ctxAlignMax = align !== null ? CORNER_APPROACH_MAX[maxB] : 0;
  ctxRootAxis = root.axis;
  ctxRootInverted = root.inverted;
  ctxCurRootCube = root.cube;
  ctxCurTailMoves = SINGLE_TAIL_ARR;
  ctxStartReady = false;
  s4Valid = 0;
  udValid = 0;

  if (p1Depth === 0) return evalG1Boundary(0, startCp, 6);
  return p1Dfs(u, sym, rawTwist, startSl, startCp, p1Depth, 6, 0);
}

function searchExplicitTail(root: OrientedRoot, tailMoves: number[], twinG: number, p1Depth: number): boolean {
  const tailLen = tailMoves.length;
  const maxB = ctxTargetLen - tailLen - p1Depth;
  if (maxB < 0 || gNodes >= gNodeLimit) return false;

  if (tailLen > 0) {
    let curC = IDENTITY_CUBIE;
    let dstC = TAIL_SCRATCH_A;
    for (let i = 0; i < tailLen; i++) {
      mulCubie(curC, MOVE_CUBIES[tailMoves[i]], dstC);
      curC = dstC;
      dstC = dstC === TAIL_SCRATCH_A ? TAIL_SCRATCH_B : TAIL_SCRATCH_A;
    }
    mulCubie(curC, root.cube, START_CUBE_SCRATCH);
  } else {
    START_CUBE_SCRATCH.copyFrom(root.cube);
  }

  const startCp = encodePerm8(START_CUBE_SCRATCH.cp, 0);
  const rawTwist = getTwist(START_CUBE_SCRATCH);
  const align = maxB <= MAX_APPROACH_B ? CORNER_APPROACH[maxB] : null;
  const twinBase = twinG >= 0 ? twinG * 40320 : -1;

  if (align !== null && align[startCp] > p1Depth) {
    if (twinBase < 0 || align[LEFT_CP[twinBase + startCp]] > p1Depth) return false;
  }
  if (p1Depth + maxB <= 10 && cornerDist(startCp, rawTwist) > p1Depth + maxB) {
    if (twinBase < 0 || cornerDist(LEFT_CP[twinBase + startCp], rawTwist) > p1Depth + maxB) return false;
  }

  const startSl = getSlice(START_CUBE_SCRATCH);
  if (p1Depth <= 7 && SLICE_TWIST_DIST[startSl * 2187 + rawTwist] > p1Depth) return false;
  const fsSym = RAW_TO_FS_SYM[(startSl << 11) | getFlip(START_CUBE_SCRATCH)];
  const u = fsSym >>> 4;
  if (p1Depth <= 7 && FS_CLASS_DIST[u] > p1Depth) return false;
  const sym = fsSym & 15;
  if (p1Depth <= 8) {
    const idx = u * 2187 + CONJ_TWIST_INV[rawTwist * 16 + sym];
    const b = P1_PRUN[idx >>> 1];
    if (((idx & 1) === 0 ? (b & 0x0f) : (b >>> 4)) > p1Depth) return false;
  }

  ctxTwinG = twinG;
  ctxMaxB = maxB;
  ctxTailLen = tailLen;
  ctxP1Depth = p1Depth;
  ctxAlignDist = align;
  ctxAlignMax = align !== null ? CORNER_APPROACH_MAX[maxB] : 0;
  ctxRootAxis = root.axis;
  ctxRootInverted = root.inverted;
  ctxCurRootCube = root.cube;
  ctxCurTailMoves = tailMoves;
  ctxStartReady = true;
  s4Stack[0] = getEdgeTuple4(START_CUBE_SCRATCH, 8);
  u4Stack[0] = getEdgeTuple4(START_CUBE_SCRATCH, 0);
  d4Stack[0] = getEdgeTuple4(START_CUBE_SCRATCH, 4);
  s4Valid = 0;
  udValid = 0;

  if (p1Depth === 0) return evalG1Boundary(0, startCp, 6);
  return p1Dfs(u, sym, rawTwist, startSl, startCp, p1Depth, 6, 0);
}

function searchCoset(root: OrientedRoot, cat: TailGroup, cid: number, p1Depth: number): boolean {
  if (cat.hasMulti[cid] === 0) {
    return searchFastSingleCid(root, cat, cid, p1Depth);
  }
  const tails = extractCosetTails(cat, cid);
  const lim = tails.length < 4 ? tails.length : 4;
  for (let i = 0; i < lim && gNodes < gNodeLimit; i++) {
    const mv = tails[i];
    const tg = mv.length > 0 ? FIRST_MOVE_TO_TWING[mv[0]] : -1;
    if (searchExplicitTail(root, mv, tg, p1Depth)) return true;
  }
  return false;
}

// ============================================================================
// 11. Balanced Multi-Stage Deterministic Orchestration
// ============================================================================

interface CubeJob {
  id: string;
  cube: Cubie;
  roots: OrientedRoot[];
  best: number[];
}

interface SumBucket {
  byRoot: number[][];
  round: number;
  done: boolean;
}

interface CubePlan {
  buckets: SumBucket[][];
  curSum: number;
  curTi: number;
  t0Order: Uint8Array;
  rootD1: Uint8Array;
  t0Pass1Done: boolean;
  t5DeepScanned: boolean;
}

function findInitialSolution(job: CubeJob, cat: TailGroup, nodeBudget: number): void {
  if (job.cube.isSolved()) {
    job.best = [];
    return;
  }
  ctxOrigCube = job.cube;
  ctxBestMoves = new Array<number>(99);
  ctxTargetLen = 98;
  ctxStopAtLen = 19;

  const prevLimit = gNodeLimit;
  gNodeLimit = gNodes + nodeBudget;

  for (let p1 = 0; p1 <= 12; p1++) {
    for (let ri = 0; ri < 6; ri++) {
      if (ctxBestMoves.length === 99) ctxTargetLen = p1 + 14;
      if (searchCoset(job.roots[ri], cat, 0, p1) && ctxBestMoves.length <= 19) break;
      if (gNodes >= gNodeLimit) break;
    }
    if (ctxBestMoves.length <= 19 || (ctxBestMoves.length <= 22 && p1 >= 9) || gNodes >= gNodeLimit) break;
  }

  if (ctxBestMoves.length === 99) {
    gNodeLimit = gNodes + 10_000_000;
    for (let p1 = 0; p1 <= 12 && ctxBestMoves.length === 99; p1++) {
      for (let ri = 0; ri < 6 && ctxBestMoves.length === 99; ri++) {
        ctxTargetLen = p1 + 18;
        searchCoset(job.roots[ri], cat, 0, p1);
      }
    }
  }

  gNodeLimit = prevLimit;
  job.best = ctxBestMoves;
}

function buildCubePlan(job: CubeJob, cat: TailGroup): CubePlan {
  const MAX_SL = 6;
  const buckets: SumBucket[][] = new Array(14);
  const temp: number[][][][][] = new Array(14);
  for (let s = 0; s <= 13; s++) {
    buckets[s] = new Array(6);
    temp[s] = new Array(6);
    for (let t = 0; t < 6; t++) {
      buckets[s][t] = { byRoot: [[], [], [], [], [], []], round: 0, done: false };
      temp[s][t] = new Array(MAX_SL);
      for (let sl = 0; sl < MAX_SL; sl++) temp[s][t][sl] = [[], [], [], [], [], []];
    }
  }

  const cTw = cat.twist, cFl = cat.flip, cSl = cat.slice, cLen = cat.len;
  const s3End = cat.lenStart[4];
  let dramProbes = 0, l2Probes = 0;
  const rootD1 = new Uint8Array(6);

  for (let ri = 0; ri < 6; ri++) {
    const r = job.roots[ri];
    const tMap = r.twistMap, fMap = r.flipMap, sMap = r.sliceMap;

    // 1. t = 0..3 (647 cosets)
    for (let cid = 0; cid < s3End; cid++) {
      const nt = tMap[cTw[cid]];
      const fsSym = RAW_TO_FS_SYM[(sMap[cSl[cid]] << 11) | fMap[cFl[cid]]];
      const d1 = p1ExactDist(fsSym >>> 4, CONJ_TWIST_INV[nt * 16 + (fsSym & 15)]);
      if (cid === 0) rootD1[ri] = d1;
      const t = cLen[cid];
      for (let p1 = d1; t + p1 <= 13; p1++) {
        const sl = p1 - d1;
        if (sl >= MAX_SL) break;
        temp[t + p1][t][sl][ri].push((p1 << 20) | cid);
      }
    }
    dramProbes += s3End;

    // 2. t = 4 (7,156 cosets): d1 <= 8 -> p1 <= 9
    {
      const twOff = cat.twOff4, twSl = cat.twSlice4, twFl = cat.twFlip4, twId = cat.twId4;
      for (let tw = 0; tw < 2187; tw++) {
        const nt = tMap[tw];
        const s0 = twOff[tw], s1 = twOff[tw + 1];
        const ntBase = nt * 16;
        for (let k = s0; k < s1; k++) {
          const fsSym = RAW_TO_FS_SYM[(sMap[twSl[k]] << 11) | fMap[twFl[k]]];
          const u = fsSym >>> 4;
          const idx = u * 2187 + CONJ_TWIST_INV[ntBase + (fsSym & 15)];
          const byte = P1_PRUN[idx >>> 1];
          const nib = (idx & 1) === 0 ? (byte & 0x0f) : (byte >>> 4);
          if (nib <= 8) {
            const cid = twId[k];
            for (let p1 = nib; p1 <= 9; p1++) {
              const sl = p1 - nib;
              if (sl >= MAX_SL) break;
              temp[4 + p1][4][sl][ri].push((p1 << 20) | cid);
            }
          }
        }
        dramProbes += s1 - s0;
      }
    }

    // 3. t = 5 (87,236 cosets): fast L2-prefiltered scan for d1 <= 6 (sum <= 11); d1=7,8 scanned lazily
    {
      const twOff = cat.twOff5, twSl = cat.twSlice5, twFl = cat.twFlip5, twId = cat.twId5;
      for (let tw = 0; tw < 2187; tw++) {
        const nt = tMap[tw];
        const s0 = twOff[tw], s1 = twOff[tw + 1];
        l2Probes += s1 - s0;
        const ntBase = nt * 16;
        for (let k = s0; k < s1; k++) {
          const nsl = sMap[twSl[k]];
          if (SLICE_TWIST_DIST[nsl * 2187 + nt] > 6) continue;
          const fsSym = RAW_TO_FS_SYM[(nsl << 11) | fMap[twFl[k]]];
          const u = fsSym >>> 4;
          if (FS_CLASS_DIST[u] > 6) continue;
          dramProbes++;
          const idx = u * 2187 + CONJ_TWIST_INV[ntBase + (fsSym & 15)];
          const byte = P1_PRUN[idx >>> 1];
          const d1 = (idx & 1) === 0 ? (byte & 0x0f) : (byte >>> 4);
          if (d1 <= 6) {
            const cid = twId[k];
            for (let p1 = d1; p1 <= 8; p1++) {
              const sl = p1 - d1;
              if (sl >= MAX_SL) break;
              temp[5 + p1][5][sl][ri].push((p1 << 20) | cid);
            }
          }
        }
      }
    }
  }

  for (let s = 0; s <= 13; s++) {
    for (let t = 0; t < 6; t++) {
      const b = buckets[s][t];
      let any = false;
      for (let ri = 0; ri < 6; ri++) {
        const dst = b.byRoot[ri];
        for (let sl = 0; sl < MAX_SL; sl++) {
          const src = temp[s][t][sl][ri];
          for (let i = 0; i < src.length; i++) dst.push(src[i]);
        }
        if (dst.length > 0) any = true;
      }
      b.done = !any;
    }
  }

  // Sort t = 0 roots by rootD1 ASCENDING (higher hit density at p1=13 first; Pass-1 cap bounds cost)
  const t0Order = new Uint8Array([0, 1, 2, 3, 4, 5]);
  for (let i = 1; i < 6; i++) {
    const cur = t0Order[i];
    const curD = rootD1[cur];
    let j = i - 1;
    while (j >= 0 && rootD1[t0Order[j]] > curD) {
      t0Order[j + 1] = t0Order[j];
      j--;
    }
    t0Order[j + 1] = cur;
  }

  gNodes += (dramProbes >>> 1) + (l2Probes >>> 5);
  return {
    buckets,
    curSum: 0,
    curTi: 0,
    t0Order,
    rootD1,
    t0Pass1Done: false,
    t5DeepScanned: false,
  };
}

function ensureT5Deep(job: CubeJob, plan: CubePlan, cat: TailGroup): void {
  if (plan.t5DeepScanned) return;
  plan.t5DeepScanned = true;

  const twOff = cat.twOff5, twSl = cat.twSlice5, twFl = cat.twFlip5, twId = cat.twId5;
  const s12 = plan.buckets[12][5];
  const s13 = plan.buckets[13][5];
  const old12: number[][] = [[], [], [], [], [], []];
  const old13: number[][] = [[], [], [], [], [], []];
  for (let ri = 0; ri < 6; ri++) {
    old12[ri] = s12.byRoot[ri]; s12.byRoot[ri] = [];
    old13[ri] = s13.byRoot[ri]; s13.byRoot[ri] = [];
  }
  const d7s13: number[][] = [[], [], [], [], [], []];

  let dramProbes = 0;
  for (let ri = 0; ri < 6; ri++) {
    const r = job.roots[ri];
    const tMap = r.twistMap, fMap = r.flipMap, sMap = r.sliceMap;
    const dst12 = s12.byRoot[ri], dst13 = s13.byRoot[ri], dst7 = d7s13[ri];
    for (let tw = 0; tw < 2187; tw++) {
      const nt = tMap[tw];
      const s0 = twOff[tw], s1 = twOff[tw + 1];
      const ntBase = nt * 16;
      for (let k = s0; k < s1; k++) {
        const fsSym = RAW_TO_FS_SYM[(sMap[twSl[k]] << 11) | fMap[twFl[k]]];
        const u = fsSym >>> 4;
        const idx = u * 2187 + CONJ_TWIST_INV[ntBase + (fsSym & 15)];
        const byte = P1_PRUN[idx >>> 1];
        const d1 = (idx & 1) === 0 ? (byte & 0x0f) : (byte >>> 4);
        if (d1 === 7) {
          const cid = twId[k];
          dst12.push((7 << 20) | cid);
          dst7.push((8 << 20) | cid);
        } else if (d1 === 8) {
          dst13.push((8 << 20) | twId[k]);
        }
      }
      dramProbes += s1 - s0;
    }
    for (let i = 0; i < old12[ri].length; i++) dst12.push(old12[ri][i]);
    for (let i = 0; i < dst7.length; i++) dst13.push(dst7[i]);
    for (let i = 0; i < old13[ri].length; i++) dst13.push(old13[ri][i]);
  }

  let any12 = false, any13 = false;
  for (let ri = 0; ri < 6; ri++) {
    if (s12.byRoot[ri].length > 0) any12 = true;
    if (s13.byRoot[ri].length > 0) any13 = true;
  }
  s12.done = !any12; s12.round = 0;
  s13.done = !any13; s13.round = 0;
  gNodes += dramProbes >>> 1;
}

function runSumBucket(job: CubeJob, b: SumBucket, cat: TailGroup, subBudget: number, stopAtLen: number): void {
  if (b.done || job.best.length <= stopAtLen || gNodes >= gNodeLimit) return;

  ctxOrigCube = job.cube;
  ctxBestMoves = job.best;
  ctxTargetLen = job.best.length - 1;
  ctxStopAtLen = stopAtLen;

  const prevLimit = gNodeLimit;
  const cap = gNodes + subBudget;
  if (cap < gNodeLimit) gNodeLimit = cap;

  const perRoot = b.byRoot;
  let maxLen = 0;
  for (let ri = 0; ri < 6; ri++) if (perRoot[ri].length > maxLen) maxLen = perRoot[ri].length;

  let round = b.round;
  while (round < maxLen && gNodes < gNodeLimit && ctxBestMoves.length > stopAtLen) {
    for (let ri = 0; ri < 6 && gNodes < gNodeLimit && ctxBestMoves.length > stopAtLen; ri++) {
      const arr = perRoot[ri];
      if (round >= arr.length) continue;
      const packed = arr[round];
      searchCoset(job.roots[ri], cat, packed & 0xfffff, packed >>> 20);
    }
    round++;
  }
  b.round = round;
  if (round >= maxLen) b.done = true;

  gNodeLimit = prevLimit;
  job.best = ctxBestMoves;
}

function runT0Sum13Fair(
  job: CubeJob,
  plan: CubePlan,
  b: SumBucket,
  cat: TailGroup,
  subBudget: number,
  stopAtLen: number,
  allowPass2: boolean,
): void {
  if (b.done || job.best.length <= stopAtLen || gNodes >= gNodeLimit) return;
  if (b.round >= 6 && !allowPass2) return;

  ctxOrigCube = job.cube;
  ctxBestMoves = job.best;
  ctxTargetLen = job.best.length - 1;
  ctxStopAtLen = stopAtLen;

  const prevLimit = gNodeLimit;
  const endAll = Math.min(gNodeLimit, gNodes + subBudget);
  const maxRound = allowPass2 ? 12 : 6;
  const order = plan.t0Order;

  let ranAny = false;
  while (b.round < maxRound && gNodes < endAll && ctxBestMoves.length > stopAtLen) {
    const isPass1 = b.round < 6;
    const ri = order[b.round % 6];
    const arr = b.byRoot[ri];
    if (arr.length === 0) {
      b.round++;
      continue;
    }
    const perRootCap = isPass1 ? 2_300_000 : 6_000_000;
    const minNeed = isPass1 ? 2_100_000 : 5_000_000;
    const remSlice = endAll - gNodes;
    if (remSlice < minNeed) {
      if (ranAny || remSlice < 1_200_000) break;
    }
    const packed = arr[0];
    const ownCap = gNodes + perRootCap;
    const rootCap = ownCap < endAll ? ownCap : endAll;
    gNodeLimit = rootCap;
    searchCoset(job.roots[ri], cat, packed & 0xfffff, packed >>> 20);
    ranAny = true;
    if (gNodes < rootCap) {
      arr.length = 0;
      b.round++;
    } else if (rootCap === ownCap) {
      b.round++;
    } else {
      break;
    }
  }
  if (b.round >= 6) plan.t0Pass1Done = true;
  if (b.round >= 12) b.done = true;

  gNodeLimit = prevLimit;
  job.best = ctxBestMoves;
}

function advancePlanBalanced13(
  job: CubeJob,
  plan: CubePlan,
  cat: TailGroup,
  nodeBudget: number,
  stopAtLen: number,
  maxSum: number,
): void {
  if (job.best.length <= stopAtLen || gNodes >= gNodeLimit) return;
  const endNodes = Math.min(gNodeLimit, gNodes + nodeBudget);

  for (let s = plan.curSum; s <= maxSum && s <= 13 && gNodes < endNodes && job.best.length > stopAtLen; s++) {
    if (s >= 12 && !plan.t5DeepScanned) ensureT5Deep(job, plan, cat);
    if (gNodes >= endNodes) { plan.curSum = s; break; }

    if (s <= 12) {
      for (let t = 0; t < 6 && gNodes < endNodes && job.best.length > stopAtLen; t++) {
        const b = plan.buckets[s][t];
        if (!b.done) runSumBucket(job, b, cat, endNodes - gNodes, stopAtLen);
      }
    } else {
      const tOrder = [5, 4, 0, 3, 2, 1];
      let any = true;
      while (any && gNodes < endNodes && job.best.length > stopAtLen) {
        any = false;
        let t15Done = true;
        for (let t = 1; t < 6; t++) if (!plan.buckets[13][t].done) { t15Done = false; break; }

        for (let step = 0; step < 6 && gNodes < endNodes && job.best.length > stopAtLen; step++) {
          const ti = plan.curTi;
          const t = tOrder[ti];
          const b = plan.buckets[13][t];
          if (b.done || (t === 0 && plan.t0Pass1Done && !t15Done)) {
            plan.curTi = (ti + 1) % 6;
            continue;
          }
          const avail = endNodes - gNodes;
          if (t === 0) {
            const cap = plan.t0Pass1Done ? 6_000_000 : 2_350_000;
            const minNeed = plan.t0Pass1Done ? 4_000_000 : 2_100_000;
            if (avail < minNeed && !t15Done) {
              plan.curTi = (ti + 1) % 6;
              continue;
            }
            const before = gNodes;
            runT0Sum13Fair(job, plan, b, cat, cap < avail ? cap : avail, stopAtLen, t15Done);
            if (gNodes > before || b.done || (plan.t0Pass1Done && !t15Done)) any = true;
            plan.curTi = (ti + 1) % 6;
          } else {
            any = true;
            const cap = 1_650_000;
            runSumBucket(job, b, cat, cap < avail ? cap : avail, stopAtLen);
            if (b.done || gNodes < endNodes) plan.curTi = (ti + 1) % 6;
          }
        }
      }
    }
    let allDone = true;
    for (let t = 0; t < 6; t++) if (!plan.buckets[s][t].done) allDone = false;
    if (allDone) plan.curSum = s + 1;
    else { plan.curSum = s; break; }
  }
}

function advanceSum14Fair(job: CubeJob, cat: TailGroup, nodeBudget: number, stopAtLen: number): void {
  if (job.best.length <= stopAtLen || gNodes >= gNodeLimit) return;
  const endAll = Math.min(gNodeLimit, gNodes + nodeBudget);
  ctxOrigCube = job.cube;
  ctxBestMoves = job.best;
  ctxTargetLen = job.best.length - 1;
  ctxStopAtLen = stopAtLen;
  const prevLimit = gNodeLimit;

  const tList = [2, 3, 4, 5];
  const perT = Math.max(800_000, Math.floor(nodeBudget / tList.length));
  for (let ti = 0; ti < tList.length && gNodes < endAll && ctxBestMoves.length > stopAtLen; ti++) {
    const t = tList[ti];
    const p1 = 14 - t;
    const s0 = cat.lenStart[t], s1 = cat.lenStart[t + 1];
    const sliceEnd = Math.min(endAll, gNodes + perT);
    gNodeLimit = sliceEnd;
    outer:
    for (let cid = s0; cid < s1; cid++) {
      for (let ri = 0; ri < 6; ri++) {
        const r = job.roots[ri];
        const nt = r.twistMap[cat.twist[cid]];
        const fsSym = RAW_TO_FS_SYM[(r.sliceMap[cat.slice[cid]] << 11) | r.flipMap[cat.flip[cid]]];
        const u = fsSym >>> 4;
        const idx = u * 2187 + CONJ_TWIST_INV[nt * 16 + (fsSym & 15)];
        const byte = P1_PRUN[idx >>> 1];
        const nib = (idx & 1) === 0 ? (byte & 0x0f) : (byte >>> 4);
        if (nib < 9) continue;
        searchCoset(r, cat, cid, p1);
        if (ctxBestMoves.length <= stopAtLen || gNodes >= sliceEnd) break outer;
      }
    }
  }

  gNodeLimit = prevLimit;
  job.best = ctxBestMoves;
}

function solveAll(jobs: CubeJob[], cat: TailGroup): void {
  const n = jobs.length;
  if (n === 0) return;

  const GLOBAL_BUDGET = 68_000_000;
  gNodes = 0;
  gNodeLimit = GLOBAL_BUDGET;

  for (let i = 0; i < n; i++) findInitialSolution(jobs[i], cat, 250_000);
  const plans: CubePlan[] = new Array(n);
  for (let i = 0; i < n; i++) plans[i] = buildCubePlan(jobs[i], cat);

  // R1a: Complete sum <= 11 on all cubes (stopAt 14)
  for (let i = 0; i < n; i++) advancePlanBalanced13(jobs[i], plans[i], cat, 800_000, 14, 11);

  // R1b: Complete sum <= 12 on cubes still >= 17 (stopAt 16)
  for (let i = 0; i < n; i++) if (jobs[i].best.length >= 17) {
    advancePlanBalanced13(jobs[i], plans[i], cat, 2_200_000, 16, 12);
  }

  // R2: Fast sum=13 pass on all >= 18 cubes
  let rem = 0;
  for (let i = 0; i < n; i++) if (jobs[i].best.length >= 18) rem++;
  for (let i = 0; i < n && rem > 0 && gNodes < gNodeLimit; i++) {
    if (jobs[i].best.length >= 18) {
      const share = Math.min(3_200_000, Math.floor((gNodeLimit - gNodes) * 0.35 / rem));
      advancePlanBalanced13(jobs[i], plans[i], cat, share, 17, 13);
      rem--;
    }
  }

  // R3: Push any cubes still >= 19 down to <= 18
  rem = 0;
  for (let i = 0; i < n; i++) if (jobs[i].best.length >= 19) rem++;
  for (let i = 0; i < n && rem > 0 && gNodes < gNodeLimit; i++) {
    if (jobs[i].best.length >= 19) {
      const share = Math.min(14_000_000, Math.floor((gNodeLimit - gNodes) * 0.75 / rem));
      const nBefore = gNodes;
      advancePlanBalanced13(jobs[i], plans[i], cat, share, 18, 13);
      const used = gNodes - nBefore;
      if (jobs[i].best.length >= 19 && plans[i].curSum > 13 && used < share && gNodes < gNodeLimit) {
        advanceSum14Fair(jobs[i], cat, share - used, 18);
      }
      rem--;
    }
  }

  // R4: Target <= 17 on remaining === 18 cubes
  rem = 0;
  for (let i = 0; i < n; i++) if (jobs[i].best.length === 18) rem++;
  for (let i = 0; i < n && rem > 0 && gNodes < gNodeLimit; i++) {
    if (jobs[i].best.length === 18) {
      const share = Math.min(6_800_000, Math.floor((gNodeLimit - gNodes) * 0.50 / rem));
      advancePlanBalanced13(jobs[i], plans[i], cat, share, 17, 13);
      rem--;
    }
  }

  // R5: Target <= 16 on === 17 cubes
  rem = 0;
  for (let i = 0; i < n; i++) if (jobs[i].best.length === 17) rem++;
  for (let i = 0; i < n && rem > 0 && gNodes < gNodeLimit; i++) {
    if (jobs[i].best.length === 17) {
      const share = Math.min(4_500_000, Math.floor((gNodeLimit - gNodes) * 0.55 / rem));
      advancePlanBalanced13(jobs[i], plans[i], cat, share, 16, 13);
      rem--;
    }
  }

  // R6: Final leftover sweep across >= 19 -> 18, 18 -> 17, 17 -> 16, 16 -> 15
  for (const targetLen of [18, 17, 16, 15]) {
    let cnt = 0;
    for (let i = 0; i < n; i++) if (targetLen === 18 ? jobs[i].best.length >= 19 : jobs[i].best.length === targetLen + 1) cnt++;
    if (cnt === 0 || gNodes >= gNodeLimit) continue;
    const frac = targetLen === 18 ? 0.55 : targetLen === 17 ? 0.55 : targetLen === 16 ? 0.65 : 1.0;
    for (let i = 0; i < n && cnt > 0 && gNodes < gNodeLimit; i++) {
      const eligible = targetLen === 18 ? jobs[i].best.length >= 19 : jobs[i].best.length === targetLen + 1;
      if (eligible) {
        const share = Math.floor((gNodeLimit - gNodes) * frac / cnt);
        advancePlanBalanced13(jobs[i], plans[i], cat, share, targetLen, 13);
        cnt--;
        let t15Done = plans[i].curSum > 13;
        if (!t15Done && plans[i].curSum === 13) {
          t15Done = true;
          for (let t = 1; t < 6; t++) if (!plans[i].buckets[13][t].done) { t15Done = false; break; }
        }
        if (jobs[i].best.length > targetLen && t15Done && gNodes < gNodeLimit) {
          advanceSum14Fair(jobs[i], cat, Math.min(6_000_000, gNodeLimit - gNodes), targetLen);
        }
      }
    }
  }
}

function main(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const ids = readdirSync(inputDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() || d.isSymbolicLink())
    .map((d) => d.name)
    .sort();
  if (ids.length === 0) return;

  const jobs: CubeJob[] = [];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const facelets = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8');
    const cube = parseFacelets(facelets);
    jobs.push({ id, cube, roots: buildOrientedRoots(cube), best: [] });
  }

  const cat = buildTailCatalog();
  solveAll(jobs, cat);

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    const sol = simplifyMoves(job.best);
    if (!applyMovesCubie(job.cube, sol).isSolved()) {
      throw new Error(`Internal verification failed for ${job.id}`);
    }
    const text = sol.map((m) => MOVE_NAMES[m]).join(' ') + '\n';
    const outInstDir = join(outputDir, job.id);
    mkdirSync(outInstDir, { recursive: true });
    writeFileSync(join(outInstDir, 'solution.txt'), text);
  }
}

main();

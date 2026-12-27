/**
 * 관계도(`/graphrag/network/`)의 자리 계산.
 *
 * 연구를 시간 축(가로 = arXiv 제출일)과 갈래의 줄(세로)에 놓는다. 한 갈래 안에서 이름표가
 * 겹치면 아랫줄로 내린다. 선은 두 가지다 — 결과 표에서 견준 연구(`baselines`)와 참고문헌에
 * 있는 연구(`cites`). 둘 다 "이 연구 → 그 연구" 방향이고, 값은 연구의 yaml(`relations`)에 있다.
 * 원의 크기는 다른 연구가 그 연구를 가리킨 횟수다.
 */
import { FAMILIES, type Family, type Study, familyOf } from './benchmarks.ts';

export type RelationKind = 'baselines' | 'cites';

export interface Relation {
	kind: RelationKind;
	/** 단추의 이름. */
	label: string;
	/** 고른 연구의 한 줄에 서는 이름 — 이 연구가 가리킨 연구, 이 연구를 가리킨 연구. */
	out: string;
	in: string;
	/** 범례 — 실선, 점선, 원의 크기. */
	legend: { out: string; in: string; size: string };
}

export const RELATIONS: Relation[] = [
	{
		kind: 'baselines',
		label: '견준 관계',
		out: '견준 연구',
		in: '이 연구를 견준 연구',
		legend: {
			out: '고른 연구가 견준 연구',
			in: '고른 연구를 견준 연구',
			size: '원이 클수록 다른 연구가 많이 견줬다',
		},
	},
	{
		kind: 'cites',
		label: '인용 관계',
		out: '인용한 연구',
		in: '이 연구를 인용한 연구',
		legend: {
			out: '고른 연구가 인용한 연구',
			in: '고른 연구를 인용한 연구',
			size: '원이 클수록 많이 인용받았다',
		},
	},
];

export interface NetNode {
	study: Study;
	x: number;
	y: number;
	/** 이름표의 어림 폭. */
	labelWidth: number;
	/** 선의 종류마다 — 이 연구가 가리킨 연구, 이 연구를 가리킨 연구, 원의 반지름. */
	out: Record<RelationKind, string[]>;
	in: Record<RelationKind, string[]>;
	r: Record<RelationKind, number>;
}

export interface NetEdge {
	from: string;
	to: string;
	d: string;
}

export interface NetLane {
	family: Family;
	/** 줄의 위 끝과 높이. */
	y: number;
	height: number;
	/** 첫 줄의 원이 서는 높이 — 갈래 이름이 여기에 맞춰 선다. */
	first: number;
}

export interface Network {
	width: number;
	height: number;
	/** 갈래 이름이 서는 왼쪽 여백의 폭. */
	gutter: number;
	nodes: NetNode[];
	lanes: NetLane[];
	/** 해가 바뀌는 자리. */
	ticks: { x: number; label: string }[];
	edges: Record<RelationKind, NetEdge[]>;
}

const WIDTH = 1120;
const GUTTER = 116;
/** 처음과 마지막 연구의 이름표 절반이 설 자리. */
const PAD_LEFT = 56;
const PAD_RIGHT = 48;
const AXIS = 30;
/** 한 줄 — 원이 위에, 이름표가 그 아래에 선다. 선은 원의 옆으로 드나들어서 이름표를 긋지 않는다. */
const ROW = 46;
const NODE_Y = 15;
const LANE_PAD = 14;
/** 이름표 글자 하나의 어림 폭(12.5px Geist). */
const CHAR = 7.2;
const LABEL_GAP = 10;

const radius = (count: number) => 4 + 1.7 * Math.sqrt(count);
const round = (n: number) => Math.round(n * 10) / 10;

/** 두 원의 중심을 잇는 굽은 선. 같은 높이면 위로 휘고, 다르면 가로로 나가서 가로로 들어온다. */
function curve(ax: number, ay: number, bx: number, by: number) {
	const dx = Math.abs(ax - bx);
	if (ay === by) {
		const lift = Math.min(44, 12 + dx * 0.14);
		return `M${round(ax)} ${ay}Q${round((ax + bx) / 2)} ${round(ay - lift)} ${round(bx)} ${by}`;
	}
	const bend = Math.max(dx / 2, 28) * (ax >= bx ? -1 : 1);
	return `M${round(ax)} ${ay}C${round(ax + bend)} ${ay} ${round(bx - bend)} ${by} ${round(bx)} ${by}`;
}

export function buildNetwork(studies: Study[]): Network {
	const ids = new Set(studies.map((study) => study.id));
	const kinds = RELATIONS.map((relation) => relation.kind);

	for (const study of studies) {
		for (const kind of kinds) {
			for (const target of study.data.relations[kind]) {
				if (!ids.has(target) || target === study.id) {
					throw new Error(`graphrag/${study.id}: relations.${kind} 의 "${target}" 은 대시보드의 다른 연구가 아니다`);
				}
			}
		}
	}

	const incoming = (id: string, kind: RelationKind) =>
		studies.filter((study) => study.data.relations[kind].includes(id)).map((study) => study.id);

	const times = studies.map((study) => study.data.submitted.getTime());
	const first = new Date(Math.min(...times));
	const start = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1);
	const end = Math.max(...times);
	const plot = WIDTH - GUTTER - PAD_LEFT - PAD_RIGHT;
	const xOf = (time: number) => GUTTER + PAD_LEFT + ((time - start) / (end - start)) * plot;

	const nodes: NetNode[] = [];
	const lanes: NetLane[] = [];
	let y = AXIS;

	for (const family of FAMILIES) {
		const members = studies
			.filter((study) => familyOf(study).key === family.key)
			.sort((a, b) => a.data.submitted.getTime() - b.data.submitted.getTime());
		if (members.length === 0) continue;

		/** 줄마다 — 마지막 이름표가 끝나는 자리. */
		const rowEnds: number[] = [];
		const placed = members.map((study) => {
			const ins = Object.fromEntries(kinds.map((kind) => [kind, incoming(study.id, kind)])) as NetNode['in'];
			const r = Object.fromEntries(kinds.map((kind) => [kind, round(radius(ins[kind].length))])) as NetNode['r'];
			const reach = Math.max(...kinds.map((kind) => r[kind]));
			const x = xOf(study.data.submitted.getTime());
			const labelWidth = study.data.name.length * CHAR;
			const half = Math.max(reach, labelWidth / 2);
			let row = rowEnds.findIndex((rowEnd) => rowEnd + LABEL_GAP <= x - half);
			if (row === -1) row = rowEnds.length;
			rowEnds[row] = x + half;
			return { study, x: round(x), row, labelWidth, in: ins, r };
		});

		const height = LANE_PAD * 2 + rowEnds.length * ROW;
		for (const node of placed) {
			nodes.push({
				study: node.study,
				x: node.x,
				y: y + LANE_PAD + node.row * ROW + NODE_Y,
				labelWidth: node.labelWidth,
				out: Object.fromEntries(kinds.map((kind) => [kind, node.study.data.relations[kind]])) as NetNode['out'],
				in: node.in,
				r: node.r,
			});
		}
		lanes.push({ family, y, height, first: y + LANE_PAD + NODE_Y });
		y += height;
	}

	const at = new Map(nodes.map((node) => [node.study.id, node]));
	const edges = Object.fromEntries(
		kinds.map((kind) => [
			kind,
			nodes.flatMap((node) =>
				node.out[kind].map((target) => {
					const to = at.get(target)!;
					return { from: node.study.id, to: target, d: curve(node.x, node.y, to.x, to.y) };
				}),
			),
		]),
	) as Network['edges'];

	const ticks: Network['ticks'] = [];
	for (let year = first.getUTCFullYear() + 1; Date.UTC(year, 0, 1) <= end; year++) {
		ticks.push({ x: round(xOf(Date.UTC(year, 0, 1))), label: String(year) });
	}

	return { width: WIDTH, height: y + 6, gutter: GUTTER, nodes, lanes, ticks, edges };
}

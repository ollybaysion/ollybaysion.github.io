/**
 * 스키마 보기(`/graphrag/schema/`)의 데이터 — 그래프를 만들 때 유형과 관계를 정해 두는 방식을 연구별로 모은다.
 *
 * 값은 연구의 yaml(`schema`)에 있다. 표의 칸은 그 yaml 의 한 줄들이다.
 * 아래에 서는 글은 같은 yaml 의 절 본문(`sections`)에서 가리킨 블록을 그대로 가져온다 — 논문의 글을 한 곳에만 둔다.
 */
import type { Study } from './benchmarks.ts';

type Schema = NonNullable<Study['data']['schema']>;
type Block = Study['data']['sections'][number]['body'][number];
export type SchemaKind = Schema['kind'];

/** 방식 — 추출을 묶는 정도가 약한 것부터. 표와 글이 이 순서로 선다. */
export const SCHEMA_KINDS: { key: SchemaKind; label: string }[] = [
	{ key: 'open', label: '자유 추출' },
	{ key: 'types', label: '유형 지정' },
	{ key: 'seed', label: '시드 스키마' },
	{ key: 'layered', label: '스키마 층 + 자유 추출 층' },
	{ key: 'ontology', label: '온톨로지' },
];

/** 표의 열 — 연구의 yaml 에서 같은 이름의 한 줄을 읽는다. */
export const SCHEMA_COLUMNS: { key: 'defines' | 'by' | 'index' | 'search'; label: string }[] = [
	{ key: 'defines', label: '미리 정하는 것' },
	{ key: 'by', label: '정하는 쪽' },
	{ key: 'index', label: '색인할 때' },
	{ key: 'search', label: '검색할 때' },
];

/** 논문의 한 자리에서 가져온 글 — 절과 소절의 제목은 논문 그대로다. */
export interface SchemaPassage {
	section: string;
	/** 소절의 제목. 절의 첫머리(소절 앞)면 빈 문자열이다. */
	sub: string;
	/** 상세 화면에서 그 절의 자리. */
	href: string;
	blocks: Block[];
}

export interface SchemaEntry {
	study: Study;
	schema: Schema;
	kind: (typeof SCHEMA_KINDS)[number];
	passages: SchemaPassage[];
}

/** 절의 본문을 소절로 나눈다 — 소절 제목(`h`)이 경계이고, 패널 자리(`attach`)는 글이 아니라서 건너뛴다. */
function subsections(body: Block[]) {
	const subs = new Map<string, Block[]>([['', []]]);
	let current = '';
	for (const block of body) {
		if (typeof block === 'object' && 'h' in block) {
			current = block.h;
			subs.set(current, []);
		} else if (!(typeof block === 'object' && 'attach' in block)) {
			subs.get(current)!.push(block);
		}
	}
	return subs;
}

function passagesOf(study: Study, schema: Schema): SchemaPassage[] {
	const fail = (message: string) => new Error(`graphrag/${study.id}.yaml 의 schema.passages — ${message}`);
	const passages: SchemaPassage[] = [];
	for (const ref of schema.passages) {
		const at = study.data.sections.findIndex((section) => section.heading === ref.section);
		if (at < 0) throw fail(`절 "${ref.section}" 이 없다`);
		const all = subsections(study.data.sections[at]!.body).get(ref.sub);
		if (!all) throw fail(`절 "${ref.section}" 에 소절 "${ref.sub}" 이 없다`);
		const blocks = all.slice(ref.skip, ref.take === undefined ? undefined : ref.skip + ref.take);
		if (blocks.length === 0 || (ref.take !== undefined && blocks.length < ref.take)) {
			throw fail(`"${ref.sub || ref.section}" 에 블록이 ${all.length}개뿐이다(skip ${ref.skip}, take ${ref.take})`);
		}
		const sub = ref.as ?? ref.sub;
		const last = passages.at(-1);
		// 같은 소절을 잇달아 가리키면 한 덩이로 붙인다.
		if (last && last.section === ref.section && last.sub === sub) last.blocks.push(...blocks);
		else passages.push({ section: ref.section, sub, href: `/graphrag/${study.id}/#sec-${at + 1}`, blocks });
	}
	return passages;
}

/** 스키마를 적어 둔 연구 — 방식의 순서로, 같은 방식 안에서는 제출일 순으로. */
export function schemaEntries(studies: Study[]): SchemaEntry[] {
	const order = (kind: SchemaKind) => SCHEMA_KINDS.findIndex((item) => item.key === kind);
	return studies
		.flatMap((study) => {
			const schema = study.data.schema;
			if (!schema) return [];
			return [{ study, schema, kind: SCHEMA_KINDS[order(schema.kind)]!, passages: passagesOf(study, schema) }];
		})
		.sort(
			(a, b) =>
				order(a.schema.kind) - order(b.schema.kind) ||
				a.study.data.submitted.getTime() - b.study.data.submitted.getTime(),
		);
}

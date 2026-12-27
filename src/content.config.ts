import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CATEGORY_NAMES } from './config/categories.ts';
import { SERIES_NAMES } from './config/series.ts';

const blog = defineCollection({
	// Load Markdown and MDX files in the `src/content/blog/` directory.
	loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
	// Type-check frontmatter using a schema
	schema: ({ image }) =>
		z.object({
			title: z.string(),
			// Transform string to Date object
			date: z.coerce.date(),
			// 등록부에 없는 카테고리를 쓰면 빌드가 여기서 죽는다.
			// (새 카테고리는 src/config/categories.json에 호와 색을 먼저 등록할 것)
			category: z.enum(CATEGORY_NAMES),
			tags: z.array(z.string()).default([]),
			// 등록부에 없는 시리즈를 쓰면 빌드가 여기서 죽는다(src/config/series.json).
			series: z.enum(SERIES_NAMES).optional(),
			// 생략하면 시리즈 안에서 날짜순으로 매긴다.
			episode: z.number().int().positive().optional(),
			description: z.string().optional(),
			updatedDate: z.coerce.date().optional(),
			heroImage: z.optional(image()),
		}),
});

/**
 * GraphRAG 연구 대시보드 — `/graphrag/`의 카드 한 장과 `/graphrag/{id}/`의 상세 한 쪽.
 * 글(blog)과 달리 좌표도 벡터도 없다 — 무대에 서지 않고 CLI의 `/graphrag`로만 간다.
 * 연구 하나 = `src/content/graphrag/{id}.yaml`. 상세 화면은 논문의 구조(초록 → 절)를 그대로 따른다.
 */
const arxivId = z.string().regex(/^\d{4}\.\d{4,5}$/);
/** 이름 한 줄과 설명 한 줄 — 색인 · 검색의 단계, 한계의 요지와 근거. */
const item = z.object({ name: z.string(), text: z.string() });
const reference = z.object({ label: z.string(), value: z.number() });
/** 막대의 색 — self: 이 연구, base: 견주는 기준, mute: 물러난 것. */
const tone = z.enum(['self', 'base', 'mute']).default('self');

/** 논문이 보고한 결과 한 덩이 — 기준값과 견주는 표(matrix)거나 막대(bars)다. */
const resultBlock = z.discriminatedUnion('kind', [
	z.object({
		kind: z.literal('matrix'),
		title: z.string(),
		/** 이 블록의 값이 무엇과 견준 것인지 — 패널 머리에 "기준 …"으로 선다. */
		baseline: z.string(),
		note: z.string().optional(),
		unit: z.string().default(''),
		digits: z.number().int().min(0).default(1),
		reference,
		columns: z.array(z.string()).min(1),
		rows: z.array(z.object({ label: z.string(), values: z.array(z.number()) })).min(1),
	}),
	z.object({
		kind: z.literal('bars'),
		title: z.string(),
		/** 이 블록의 값이 무엇과 견준 것인지 — 패널 머리에 "기준 …"으로 선다. */
		baseline: z.string(),
		note: z.string().optional(),
		unit: z.string().default(''),
		digits: z.number().int().min(0).default(1),
		max: z.number().positive().optional(),
		reference: reference.optional(),
		rows: z
			.array(
				z.object({
					label: z.string(),
					detail: z.string().optional(),
					/** 값 하나, 또는 [아래, 위] 범위 — 둘 중 하나를 적는다. */
					value: z.number().optional(),
					range: z.tuple([z.number(), z.number()]).optional(),
					tone,
				}),
			)
			.min(1),
	}),
]);

/** 글 한 덩이 — 굵게 서는 첫 문장(`lead`)과 풀어 쓴 문단들. 문단 안의 **낱말**은 굵게 선다. */
const passage = z.object({ lead: z.string(), body: z.array(z.string()).default([]) });

/** 본문의 표 — 논문의 표를 옮긴 것. 칸은 글자 그대로 적는다(끝자리 0을 지킨다). */
const paperTable = z.object({
	caption: z.string(),
	head: z.array(z.string()).min(1),
	rows: z.array(z.array(z.string())).min(1),
});

/**
 * 본문 한 덩이 — 문단은 글자열 하나다. 문단 안의 **낱말**은 강조로, `낱말`은 코드 글꼴로 선다.
 * h: 소절 제목(원문 그대로) · list: 목록 · quote: 원문을 그대로 인용한 문장 · eq: 식
 * fig: 논문 그림의 설명(그림은 원문으로 잇는다) · table: 논문의 표
 * attach: 대시보드의 패널이 서는 자리 — citations(서론이 인용한 연구) · figure(도식) · results(차트)
 */
const paperBlock = z.union([
	z.string(),
	z.object({ h: z.string() }).strict(),
	z.object({ list: z.array(z.string()).min(1) }).strict(),
	z.object({ quote: z.string() }).strict(),
	z.object({ eq: z.string() }).strict(),
	z.object({ fig: z.string(), id: z.string().optional() }).strict(),
	z.object({ table: paperTable }).strict(),
	z.object({ attach: z.enum(['citations', 'figure', 'results']) }).strict(),
]);

/** 논문의 절 하나 — `heading`은 논문의 번호와 제목 그대로다("1 Introduction"). */
const paperSection = z.object({ heading: z.string(), body: z.array(paperBlock).min(1) });

/** 서론이 인용한 연구 하나. */
const citation = z.object({
	/** 논문에 적힌 인용 표기 — "Lewis et al., 2020". */
	ref: z.string(),
	title: z.string(),
	/** 서론이 이 연구를 무엇으로 인용했나. */
	as: z.string(),
	group: z.string().optional(),
	/** 참고문헌에 arXiv 번호가 적혀 있을 때만. */
	arxiv: arxivId.optional(),
	/** 이 대시보드에 있는 연구면 그 id. */
	study: z.string().optional(),
});

const graphrag = defineCollection({
	loader: glob({ base: './src/content/graphrag', pattern: '**/*.yaml' }),
	schema: z.object({
		/** 메뉴 · 카드 · 상세 머리에 적는 방법 이름. */
		name: z.string(),
		/** 논문 제목 — 원문 그대로. */
		paper: z.string(),
		authors: z.array(z.string()).min(1),
		/** 소속 한 줄. */
		org: z.string(),
		/** arXiv 첫 제출일. */
		submitted: z.coerce.date(),
		/** 게재처. 프리프린트만 있으면 비운다. */
		venue: z.string().optional(),
		/** arXiv 번호 — 따옴표로 감싼다(소수로 읽히면 끝자리 0이 떨어진다). */
		arxiv: arxivId,
		code: z.string().url().optional(),
		/** 옮긴 본문의 arXiv 판(v2 → 2). */
		version: z.number().int().positive(),
		/**
		 * arXiv 에 적힌 라이선스 — 본문을 옮겨 실을 수 있는지를 정한다.
		 * cc-by · cc-by-sa · cc-by-nc-sa 는 본문을 번역해 싣는다. 나머지는 절마다 요약과 짧은 인용만 싣는다.
		 */
		license: z.enum(['cc-by', 'cc-by-sa', 'cc-by-nc-sa', 'cc-by-nc-nd', 'arxiv']),
		/** 방법의 갈래 — 색과 메뉴의 묶음을 정한다(`lib/graphrag/benchmarks.ts`의 FAMILIES). */
		family: z.enum(['summary', 'index', 'expand', 'agent', 'learned']),
		/**
		 * 대시보드의 다른 연구와의 관계 — 값은 그 연구의 id 다. 관계도(`/graphrag/network/`)가 쓴다.
		 * `cites`는 이 논문의 참고문헌에 있는 연구, `baselines`는 결과 표에서 견준 연구다.
		 */
		relations: z
			.object({
				cites: z.array(z.string()).default([]),
				baselines: z.array(z.string()).default([]),
			})
			.default({ cites: [], baselines: [] }),
		/**
		 * 스키마 — 그래프를 만들 때 유형과 관계를 어떻게 정해 두는가. 스키마 보기(`/graphrag/schema/`)가 쓴다.
		 * `defines` · `by` · `index` · `search`는 표의 칸이고 한 줄씩이다.
		 * `passages`는 이 파일의 절 본문에서 그 내용을 적은 자리를 가리킨다: `section`은 절의 제목,
		 * `sub`는 소절의 제목(`h`), `skip` · `take`는 그 소절 안의 블록 범위다(비우면 소절 전체).
		 * 논문의 표가 다른 소절 자리에 떠 있으면 `as`에 그 표가 속한 소절을 적는다.
		 */
		schema: z
			.object({
				kind: z.enum(['open', 'types', 'seed', 'layered', 'ontology']),
				defines: z.string(),
				by: z.string(),
				index: z.string(),
				search: z.string(),
				passages: z
					.array(
						z.object({
							section: z.string(),
							sub: z.string().default(''),
							skip: z.number().int().min(0).default(0),
							take: z.number().int().min(1).optional(),
							as: z.string().optional(),
						}),
					)
					.min(1),
			})
			.optional(),
		/**
		 * 왜 읽나 — 성과 → 기여 → 문제 → 기준. 넷 다 한 줄이고, 그 줄만 읽어도 뜻이 통해야 한다.
		 * 풀이는 적지 않는다 — 풀이는 아래 논문 본문이 한다.
		 */
		why: z.object({
			result: z.string(),
			contribution: z.string(),
			problem: z.string(),
			/** 기준(baseline) — `name`은 차트의 기준 줄과 같은 이름이다. */
			baseline: z.object({ name: z.string(), text: z.string() }),
		}),
		/** 도식 종류 — 그림은 `components/graphrag/Figure.astro`가 그린다. 비우면 갈래의 도식이 선다. */
		figure: z.enum(['communities', 'tree', 'dual-level', 'ppr', 'walk', 'subgraph']).optional(),
		/** 초록 — 원문을 그대로 옮긴다. */
		abstract: z.array(z.string()).default([]),
		/** 논문의 절 — 논문의 순서와 제목 그대로. */
		sections: z.array(paperSection).default([]),
		/** 서론이 인용한 연구 — 처음 나온 순서. */
		citations: z.array(citation).default([]),
		/** 논문이 내세우는 수치 — 타일 넷까지. `note`에 견줄 값(기준)과 방향을 적는다. */
		kpis: z
			.array(z.object({ label: z.string(), value: z.string(), note: z.string() }))
			.min(1)
			.max(4),
		/** 색인 · 검색의 단계 — 도식 옆에 번호 순서로 선다. 본문을 옮겨 실은 연구는 비운다. */
		indexing: z.array(item).default([]),
		retrieval: z.array(item).default([]),
		results: z.array(resultBlock).default([]),
		/** 수치를 읽을 때 알아 둘 것 — 넷까지. 요지(`lead`)와 그 근거(`body`). */
		caveats: z.array(passage).max(4).default([]),
		/** 다른 연구가 이 방법을 잰 값 — 공통 벤치마크(`shared`)에 없는 것만 적는다. */
		elsewhere: z
			.array(
				z.object({
					source: z.string(),
					arxiv: arxivId,
					task: z.string(),
					metric: z.string(),
					baseline: z.number(),
					value: z.number(),
				}),
			)
			.default([]),
		/**
		 * 여러 연구를 한 조건에서 잰 값 — 열의 뜻과 기준 줄은 `lib/graphrag/benchmarks.ts`에 있다.
		 * 값이 없는 벤치마크에서는 이 연구의 줄이 빠진다.
		 */
		shared: z
			.object({
				bench: z.array(z.number()).length(8).optional(),
				qa: z.array(z.number()).length(8).optional(),
				cost: z
					.object({
						indexTokensM: z.number(),
						indexMin: z.number(),
						querySec: z.number(),
						gpuGb: z.number(),
					})
					.optional(),
			})
			.default({}),
	}),
});

export const collections = { blog, graphrag };

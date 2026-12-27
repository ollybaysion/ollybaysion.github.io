/**
 * GraphRAG 대시보드가 여러 연구를 한 표에 놓을 때 쓰는 공통 벤치마크.
 *
 * 열의 뜻과 기준 줄, 방법의 갈래(FAMILIES)는 여기에, 연구마다의 값은 그 연구의 yaml 에 있다.
 * 연구를 더하면 yaml에 값만 적는다 — 표와 막대는 값이 있는 연구를 알아서 줄 세운다.
 */
import type { CollectionEntry } from 'astro:content';

export type Study = CollectionEntry<'graphrag'>;

export interface Source {
	/** 화면에 적는 이름. */
	label: string;
	arxiv: string;
	/** 논문 안의 자리 — "표 2". */
	where: string;
}

export interface Benchmark {
	key: 'bench' | 'qa';
	title: string;
	/** 실험 조건 한 줄. */
	condition: string;
	source: Source;
	/** 열 묶음 — 묶음의 열을 이어 붙인 순서가 값의 순서다. */
	groups: { label: string; columns: string[] }[];
	/** 견주는 기준 — 그래프 없이 답한 값. */
	baseline: { label: string; values: number[] };
	digits: number;
	/** 차이 막대를 끊는 값 — 한 줄의 차이가 유난히 커서 나머지 막대가 점이 될 때만 둔다. */
	clip?: number;
	/** 값을 읽을 때 알아야 하는 조건. */
	caveat?: string;
	/** 표를 읽는 법 — 열의 뜻, 점수의 뜻, 기준이 무엇인지. 문단 안의 **낱말**은 굵게 선다. */
	guide: string[];
}

export const BENCHMARKS: Benchmark[] = [
	{
		key: 'bench',
		title: '질문 유형별 정확도',
		condition: '답 생성 GPT-4o-mini · 정확도(%)',
		source: { label: 'GraphRAG-Bench', arxiv: '2506.05690', where: '표 2' },
		groups: [
			{ label: '소설', columns: ['사실 조회', '복합 추론', '요약', '창작 생성'] },
			{ label: '의학', columns: ['사실 조회', '복합 추론', '요약', '창작 생성'] },
		],
		baseline: {
			label: '벡터 RAG + 리랭크',
			values: [60.92, 42.93, 51.3, 38.26, 64.73, 58.64, 65.75, 60.61],
		},
		digits: 2,
		guide: [
			'질문을 네 종류로 나눠 답의 정확도(%)를 잰다. **사실 조회**는 한 곳에 적힌 사실을 찾는 질문이다. **복합 추론**은 여러 곳의 사실을 이어야 풀리는 질문이다. **요약**은 흩어진 내용을 간추리는 질문이고, **창작 생성**은 문서를 바탕으로 새 글을 쓰는 과제다.',
			'기준은 그래프 없이 답하는 벡터 RAG 에 리랭커(찾은 조각을 다시 줄 세우는 모델)를 붙인 것이다. 칸마다 점수, 기준과의 차이, 차이 막대가 선다. 막대가 가운데 눈금의 오른쪽이면 기준보다 정확하다.',
		],
	},
	{
		key: 'qa',
		title: 'QA 과제 7종의 F1',
		condition: '답 생성 Llama-3.3-70B · 임베딩 NV-Embed-v2',
		source: { label: 'HippoRAG 2 논문', arxiv: '2502.14802', where: '표 2' },
		groups: [
			{ label: '사실 조회', columns: ['NQ', 'PopQA'] },
			{ label: '멀티홉', columns: ['MuSiQue', '2Wiki', 'HotpotQA', 'LV-Eval'] },
			{ label: '긴 글 이해', columns: ['NarrativeQA'] },
			{ label: '', columns: ['평균'] },
		],
		baseline: {
			label: '벡터 RAG',
			values: [61.9, 55.7, 45.7, 61.5, 75.3, 9.8, 25.7, 57.0],
		},
		digits: 1,
		clip: 20,
		caveat: 'GraphRAG · LightRAG 는 지역(local) 모드로 잰 값이다.',
		guide: [
			'정답이 정해진 질문으로 잰다. 점수는 **F1** 이다. 모델의 답과 정답이 낱말 단위로 겹치는 정도이고, 0~100 가운데 높을수록 좋다.',
			'**사실 조회**는 답이 문단 하나에 있는 질문이다. **멀티홉**은 문단 여러 개의 사실을 이어야 풀리는 질문이다. **긴 글 이해**는 긴 이야기 전체를 이해해야 답하는 질문이다. 기준은 그래프 없이 임베딩 모델(NV-Embed-v2)로 문단을 찾는 벡터 RAG 다.',
		],
	},
];

export type CostKey = 'indexTokensM' | 'indexMin' | 'querySec' | 'gpuGb';

export interface CostMetric {
	key: CostKey;
	label: string;
	unit: string;
	/** 기준(벡터 RAG)의 값. */
	baseline: number;
	/** 단위 하나의 크기 — 기준이 0이라 배수를 못 낼 때, 문단 하나당 값으로 바꿔 적는 데 쓴다. */
	unitSize?: number;
	/** 기준 줄에 붙는 한마디. */
	baselineNote?: string;
	/** 이 값이 무엇이고 왜 보는가. */
	why: string;
}

/** 색인과 답에 드는 값 — 같은 말뭉치에서 잰 것. 네 값 모두 작을수록 좋다. */
export const COST: {
	title: string;
	condition: string;
	source: Source;
	baselineLabel: string;
	/** 잰 말뭉치의 문단 수. */
	passages: number;
	/** 패널의 첫 글 — 네 값을 묶어 읽는 법. */
	lead: string;
	metrics: CostMetric[];
} = {
	title: '색인과 답에 드는 값',
	condition: 'MuSiQue 말뭉치 · 문단 11,656개 · LLM 은 Llama-3.3-70B',
	source: { label: 'HippoRAG 2 논문', arxiv: '2502.14802', where: '표 12' },
	baselineLabel: '벡터 RAG',
	passages: 11656,
	lead: '그래프 RAG 는 값을 두 번 낸다. **색인**은 질문을 받기 전에 문서를 가공해 두는 일이다. 처음에 한 번 하고, 문서가 바뀌면 다시 한다. **검색과 답**은 질문마다 한다. 네 값 모두 작을수록 좋다. 회색 막대가 그래프 없이 답하는 벡터 RAG 이고, 막대 옆에 그 값의 몇 배인지를 적었다.',
	metrics: [
		{
			key: 'indexTokensM',
			label: '색인 때 LLM 이 읽는 토큰',
			unit: 'M',
			baseline: 0,
			unitSize: 1e6,
			baselineNote: 'LLM 을 쓰지 않는다',
			why: '그래프를 만들려면 LLM 이 문단을 하나하나 읽고 대상과 관계를 뽑는다. 토큰은 LLM 이 글을 세는 단위이고, LLM 을 쓰는 값(요금이나 GPU 시간)은 읽는 토큰 수에 비례한다. 그래서 이 값이 그래프 RAG 를 쓰려고 먼저 내는 돈이다. M 은 백만이다.',
		},
		{
			key: 'indexMin',
			label: '색인 시간',
			unit: '분',
			baseline: 12.1,
			why: '말뭉치를 처음 색인하는 데 걸린 시간이다. 벡터 RAG 는 문단의 임베딩만 만들면 된다. 그래프 RAG 는 그 위에 LLM 이 문단을 읽는 시간이 든다.',
		},
		{
			key: 'querySec',
			label: '질문 하나에 답하는 시간',
			unit: '초',
			baseline: 0.3,
			why: '질문을 받고 답을 낼 때까지 걸린 시간이다. 사용자가 기다리는 시간이다. 대화형 서비스에서는 이 값이 쓸 수 있는지를 가른다.',
		},
		{
			key: 'gpuGb',
			label: '답하는 동안의 GPU 메모리',
			unit: 'GB',
			baseline: 1.7,
			why: '질문에 답하는 동안 검색이 쓰는 GPU 메모리다. LLM 자체의 몫은 뺀 값이다. 어떤 장비에 올릴 수 있는지를 정한다. HippoRAG 2 가 큰 것은 트리플의 임베딩까지 올려 두기 때문이다.',
		},
	],
};

const escapeHtml = (text: string) =>
	text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** 문단 안의 **낱말**을 굵게 세운 HTML — 나머지 글자는 그대로 둔다. */
export const rich = (text: string) => escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/** 논문 본문의 문단 — **강조**는 형광펜(`<mark>`)으로, `낱말`은 코드 글꼴로 선다. */
export const paperHtml = (text: string) =>
	escapeHtml(text)
		.replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>')
		.replace(/`([^`]+)`/g, '<code>$1</code>');

export type FigureKind = NonNullable<Study['data']['figure']>;
export type FamilyKey = Study['data']['family'];

export interface Family {
	key: FamilyKey;
	label: string;
	/** 한 줄 뜻 — 그래프를 어디에 쓰는가. */
	meaning: string;
	/** 색 자리(`graphrag.css`의 --g-s1…8) — 색은 갈래를 가리킨다. */
	slot: number;
	/** 갈래의 도식 — 연구가 자기 도식을 적지 않으면 이것이 선다. */
	figure: FigureKind;
}

/**
 * 방법의 갈래 — 그래프를 어디에 쓰는가로 나눈다. 메뉴와 개요가 이 순서로 묶는다.
 * 색은 연구가 아니라 갈래의 것이다: 연구는 계속 늘고, 가를 수 있는 색은 여덟이 끝이다.
 */
export const FAMILIES: Family[] = [
	{
		key: 'summary',
		label: '요약 계층',
		meaning: '그래프나 트리로 묶고, 묶음마다 요약을 미리 써 둔다.',
		slot: 1,
		figure: 'communities',
	},
	{
		key: 'index',
		label: '그래프 색인',
		meaning: '엔티티와 관계를 검색 키로 삼아 찾는다.',
		slot: 2,
		figure: 'dual-level',
	},
	{
		key: 'expand',
		label: '그래프 확장',
		meaning: '찾은 씨앗에서 그래프를 따라 점수나 범위를 넓힌다.',
		slot: 3,
		figure: 'ppr',
	},
	{
		key: 'agent',
		label: '탐색 에이전트',
		meaning: 'LLM 이 걸음마다 다음에 볼 곳을 고르며 그래프를 탐색한다.',
		slot: 4,
		figure: 'walk',
	},
	{
		key: 'learned',
		label: '학습한 모델',
		meaning: '그래프에서 답의 경로나 부분 그래프를 찾거나 읽는 모델을 학습한다.',
		slot: 5,
		figure: 'subgraph',
	},
];

const familyIndex = (study: Study) => FAMILIES.findIndex((family) => family.key === study.data.family);

export const familyOf = (study: Study) => FAMILIES[familyIndex(study)]!;

/** 메뉴와 카드가 서는 순서 — 갈래의 순서, 그 안에서는 제출일. */
export const byFamily = (a: Study, b: Study) =>
	familyIndex(a) - familyIndex(b) || a.data.submitted.getTime() - b.data.submitted.getTime();

/** 연구의 색 — 그 연구가 든 갈래의 색이다. */
export const colorOf = (study: Study) => `var(--g-s${familyOf(study).slot})`;

export const figureOf = (study: Study): FigureKind => study.data.figure ?? familyOf(study).figure;

/**
 * 라이선스 — arXiv 에 적힌 값. `translate`가 참이면 본문을 번역해 싣는다.
 * 나머지는 초록(arXiv 가 CC0 로 내놓는다)만 옮기고, 본문은 절마다 요약과 짧은 인용을 싣는다.
 */
export const LICENSES: Record<
	Study['data']['license'],
	{ label: string; url: string; translate: boolean }
> = {
	'cc-by': {
		label: 'CC BY 4.0',
		url: 'https://creativecommons.org/licenses/by/4.0/',
		translate: true,
	},
	'cc-by-sa': {
		label: 'CC BY-SA 4.0',
		url: 'https://creativecommons.org/licenses/by-sa/4.0/',
		translate: true,
	},
	'cc-by-nc-sa': {
		label: 'CC BY-NC-SA 4.0',
		url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
		translate: true,
	},
	'cc-by-nc-nd': {
		label: 'CC BY-NC-ND 4.0',
		url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
		translate: false,
	},
	arxiv: {
		label: 'arXiv 기본 라이선스',
		url: 'https://arxiv.org/licenses/nonexclusive-distrib/1.0/license.html',
		translate: false,
	},
};

export const arxivUrl = (id: string) => `https://arxiv.org/abs/${id}`;

/** 논문 HTML 의 한 자리 — 그림 · 표의 번호(`S3.F1`)로 잇는다. */
export const arxivAnchor = (id: string, version: number, anchor: string) =>
	`https://arxiv.org/html/${id}v${version}#${anchor}`;

/** 부호를 붙인 차이 — 음수는 빼기 기호(−)로 적는다. */
export const signed = (n: number, digits: number) =>
	`${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(digits)}`;

/** 벤치마크의 열을 묶음 이름과 함께 한 줄로 편다. */
export const flatColumns = (benchmark: Benchmark) =>
	benchmark.groups.flatMap((group) =>
		group.columns.map((column, i) => ({ group: group.label, column, first: i === 0 })),
	);

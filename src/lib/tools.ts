export interface Tool {
  id: string;
  name: string;
  description: string;
  icon: string;
  href: string;
}

export const tools: Tool[] = [
  {
    id: "honorific",
    name: "경어체 변환",
    description: "한글 텍스트를 높임말로",
    icon: "🙇",
    href: "/tools/honorific",
  },
  {
    id: "declarative",
    name: "평서문 변환",
    description: "한글 텍스트를 평서문으로",
    icon: "📝",
    href: "/tools/declarative",
  },
  {
    id: "russian-briefing",
    name: "러시아 대변인 브리핑",
    description: "텍스트를 러시아 대변인 스타일로",
    icon: "🇷🇺",
    href: "/tools/russian-briefing",
  },
  {
    id: "counter",
    name: "글자수 체크",
    description: "텍스트 길이·단어·바이트",
    icon: "🔢",
    href: "/tools/counter",
  },
  {
    id: "regex",
    name: "정규식 치환",
    description: "패턴 매칭 & 텍스트 변환",
    icon: "🔍",
    href: "/tools/regex",
  },
  {
    id: "diff",
    name: "텍스트 비교",
    description: "두 텍스트의 차이(Diff) 비교",
    icon: "🆚",
    href: "/tools/diff",
  },
  {
    id: "encoding",
    name: "인코딩 / 디코딩",
    description: "URL, Base64, HTML 등 변환",
    icon: "🔐",
    href: "/tools/encoding",
  },
  {
    id: "image",
    name: "이미지 리사이즈",
    description: "크기·포맷 변환",
    icon: "🖼️",
    href: "/tools/image",
  },
  {
    id: "date-convert",
    name: "날짜 변환",
    description: "양력·음력·페르시아력 변환",
    icon: "📅",
    href: "/tools/date-convert",
  },
  {
    id: "modbus",
    name: "Modbus 해석",
    description: "RTU·ASCII·TCP 패킷 해석/변환",
    icon: "🔌",
    href: "/tools/modbus",
  },
];

/** 도구 페이지의 <title>·설명 (각 도구의 layout.tsx에서 사용) */
export function toolMetadata(id: string): { title: string; description: string } {
  const tool = tools.find((t) => t.id === id);
  if (!tool) throw new Error(`알 수 없는 도구: ${id}`);
  return { title: tool.name, description: `${tool.name} — ${tool.description}` };
}

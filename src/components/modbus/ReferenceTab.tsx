import { FUNCTIONS, EXCEPTIONS, TABLE_NAME, type TableKind } from "@/lib/modbus/pdu";
import { hex2 } from "@/lib/modbus/codec";
import { Card } from "./ui";

const th = "py-1.5 pr-3 font-medium text-left text-gray-500";
const td = "py-1.5 pr-3 align-top";

const FRAMES: { name: string; parts: [string, string][]; note: string }[] = [
  {
    name: "RTU (RS-485/232)",
    parts: [["주소", "1"], ["기능", "1"], ["데이터", "0~252"], ["CRC (하위→상위)", "2"]],
    note: "프레임 앞뒤로 3.5문자 이상 무통신. 최대 256바이트.",
  },
  {
    name: "ASCII",
    parts: [["':'", "1"], ["주소", "2"], ["기능", "2"], ["데이터", "0~504"], ["LRC", "2"], ["CR LF", "2"]],
    note: "바이트를 16진수 문자 2개로 표기. 7비트 데이터도 가능.",
  },
  {
    name: "TCP (MBAP)",
    parts: [["트랜잭션 ID", "2"], ["프로토콜 ID=0", "2"], ["길이", "2"], ["유닛 ID", "1"], ["기능", "1"], ["데이터", "0~252"]],
    note: "포트 502. 체크섬 없음(TCP가 보장). 길이 = 유닛 ID부터 끝까지 바이트 수.",
  },
];

const TABLES: { t: TableKind; access: string; fc: string; size: string }[] = [
  { t: "coil", access: "읽기/쓰기", fc: "01, 05, 0F", size: "1비트" },
  { t: "discrete", access: "읽기 전용", fc: "02", size: "1비트" },
  { t: "input", access: "읽기 전용", fc: "04", size: "16비트" },
  { t: "holding", access: "읽기/쓰기", fc: "03, 06, 10, 16, 17", size: "16비트" },
];

export function ReferenceTab() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="기능 코드">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-gray-200"><th className={th}>코드</th><th className={th}>기능</th><th className={th}>비고</th></tr></thead>
            <tbody>
              {Object.entries(FUNCTIONS).map(([k, f]) => (
                <tr key={k} className="border-b border-gray-100 last:border-b-0">
                  <td className={`${td} font-mono`}>{hex2(Number(k))} ({Number(k)})</td>
                  <td className={td}><span className="text-gray-800">{f.ko}</span><span className="block text-[11px] text-gray-400">{f.name}</span></td>
                  <td className={`${td} text-gray-500`}>{[f.serialOnly && "시리얼 전용", f.echo && "응답=요청 에코"].filter(Boolean).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="space-y-4">
        <Card title="예외 코드 (응답 기능 코드 = 요청 + 0x80)">
          <table className="w-full text-xs">
            <tbody>
              {Object.entries(EXCEPTIONS).map(([k, e]) => (
                <tr key={k} className="border-b border-gray-100 last:border-b-0">
                  <td className={`${td} font-mono`}>{hex2(Number(k))}</td>
                  <td className={td}><span className="text-gray-800">{e.ko}</span> <span className="text-gray-400">({e.name})</span><span className="block text-[11px] text-gray-500">{e.desc}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="데이터 영역과 주소 표기">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-gray-200"><th className={th}>영역</th><th className={th}>접근</th><th className={th}>크기</th><th className={th}>기능</th></tr></thead>
            <tbody>
              {TABLES.map((r) => (
                <tr key={r.t} className="border-b border-gray-100 last:border-b-0">
                  <td className={td}>{TABLE_NAME[r.t]}</td><td className={td}>{r.access}</td><td className={td}>{r.size}</td><td className={`${td} font-mono`}>{r.fc}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-gray-500">
            패킷 안 주소는 0부터 시작합니다. 설명서의 40001은 보유 레지스터 주소 0, 30010은 입력 레지스터 주소 9입니다.
            설명서 주소가 하나씩 어긋나 보이면 0/1 기준 차이일 가능성이 큽니다.
          </p>
        </Card>
      </div>

      <Card title="프레임 구조">
        <div className="space-y-4">
          {FRAMES.map((f) => (
            <div key={f.name}>
              <p className="text-xs font-semibold text-gray-700 mb-1.5">{f.name}</p>
              <div className="flex flex-wrap gap-1">
                {f.parts.map(([n, size]) => (
                  <span key={n} className="text-[11px] px-2 py-1 rounded border border-gray-200 bg-gray-50 text-gray-700">
                    {n} <span className="text-gray-400">{size}B</span>
                  </span>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-gray-400">{f.note}</p>
            </div>
          ))}
          <p className="text-[11px] text-gray-500">RTU over TCP(게이트웨이 일부): TCP 위에 RTU 프레임(CRC 포함)을 그대로 보냅니다. 해석 탭에서 RTU로 읽으면 됩니다.</p>
        </div>
      </Card>

      <Card title="RS-485 / RS-232 점검 목록">
        <ul className="text-xs text-gray-700 space-y-1.5 list-disc list-inside">
          <li><b>RS-232</b>: 1:1 연결, 최대 약 15m. TX↔RX 교차, GND 공통.</li>
          <li><b>RS-485</b>: 2선 반이중 멀티드롭, 최대 1200m·32 단위부하. 데이지 체인으로 연결하고 스타 배선은 피합니다.</li>
          <li>A/B(D−/D+) 표기는 제조사마다 반대인 경우가 있습니다. 응답이 전혀 없으면 두 선을 바꿔 보세요.</li>
          <li>버스 양 끝에만 120Ω 종단 저항. 바이어스(풀업/풀다운)는 마스터 쪽 한 곳에서.</li>
          <li>신호 GND(공통선)를 연결하고, 차폐선은 한쪽만 접지합니다.</li>
          <li>모든 장치의 속도·패리티·정지 비트가 같아야 합니다. 슬레이브 ID는 1~247, 겹치면 안 됩니다.</li>
          <li>CRC 오류가 잦으면: 종단·접지·속도 확인, 마스터의 프레임 간 대기(t3.5) 부족 여부 확인.</li>
          <li>예외 02(잘못된 주소)는 대부분 주소 0/1 기준 차이 또는 지원하지 않는 범위입니다.</li>
        </ul>
      </Card>
    </div>
  );
}

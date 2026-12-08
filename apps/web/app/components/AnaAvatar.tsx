'use client';

import { useEffect, useId, useState } from 'react';
import { EVENTO_ESTADO_ANA, type EstadoAna } from '../ana/estado';

const C = 50;
const ponto = (raio: number, graus: number): readonly [number, number] => {
  const a = (graus * Math.PI) / 180;
  return [C + raio * Math.cos(a), C + raio * Math.sin(a)];
};
const n2 = (n: number) => n.toFixed(2);
const caminho = (pts: ReadonlyArray<readonly [number, number]>) =>
  `M${pts.map(([x, y]) => `${n2(x)} ${n2(y)}`).join(' L')} Z`;

const R = 34; // pontas do cristal
const RI = R / Math.sqrt(3); // hexágono interno do cristal
const R_ARO = 43; // aro hexagonal externo
const ANGULOS_PONTA = [-90, -30, 30, 90, 150, 210];

const TRIANGULO_A = caminho([-90, 30, 150].map((g) => ponto(R, g)));
const TRIANGULO_B = caminho([90, 210, 330].map((g) => ponto(R, g)));
const HEXAGONO_INTERNO = caminho([-60, 0, 60, 120, 180, 240].map((g) => ponto(RI, g)));
const ARO_EXTERNO = caminho([-90, -30, 30, 90, 150, 210].map((g) => ponto(R_ARO, g)));
const ARO_MENOR = caminho([0, 60, 120, 180, 240, 300].map((g) => ponto(10.5, g)));
const NUCLEO_HEX = caminho([-90, -30, 30, 90, 150, 210].map((g) => ponto(6.2, g)));
const FACETAS = ANGULOS_PONTA.map((g) =>
  caminho([ponto(R, g), ponto(RI, g - 30), ponto(RI, g + 30)]),
);
const RAIOS = [
  ...ANGULOS_PONTA.map((g) => [ponto(R, g), ponto(8, g)] as const),
  ...[-60, 0, 60, 120, 180, 240].map((g) => [ponto(RI, g), ponto(8, g)] as const),
];
const PONTOS_ARO = ANGULOS_PONTA.map((g) => ponto(R_ARO, g));
const PONTOS_CRISTAL = [
  ...ANGULOS_PONTA.map((g) => ponto(R, g)),
  ...[-60, 0, 60, 120, 180, 240].map((g) => ponto(RI, g)),
];

// Grade de hexágonos ao fundo (estilo vitral), calculada uma vez.
const GRADE = (() => {
  const raio = 6.6;
  const dx = Math.sqrt(3) * raio;
  const dy = 1.5 * raio;
  const partes: string[] = [];
  for (let j = -8; j <= 8; j += 1) {
    for (let i = -8; i <= 8; i += 1) {
      const x = C + i * dx + (Math.abs(j) % 2 ? dx / 2 : 0);
      const y = C + j * dy;
      if (Math.hypot(x - C, y - C) > 56) continue;
      const vertices = [-90, -30, 30, 90, 150, 210].map((g) => {
        const a = (g * Math.PI) / 180;
        return [x + raio * Math.cos(a), y + raio * Math.sin(a)] as const;
      });
      partes.push(caminho(vertices));
    }
  }
  return partes.join(' ');
})();

/**
 * Símbolo do Hexa: um cristal de IA (facetas e hexágonos como a pirâmide de vidro do Louvre),
 * com energia correndo pelas linhas e um núcleo aceso no centro. Sem imagem de pessoa.
 * As cores seguem --holo-a/--holo-b (mudam com o painel) e o símbolo reage ao estado da
 * conversa (parado, pensando, respondendo).
 */
export function AnaAvatar({
  tamanho = 'lg',
  ativando = false,
}: Readonly<{ tamanho?: 'lg' | 'sm' | 'mini'; ativando?: boolean }>) {
  const [estado, setEstado] = useState<EstadoAna>('ocioso');
  const uid = useId().replace(/:/g, '');

  useEffect(() => {
    function reagir(event: Event) {
      const { detail } = event as CustomEvent<EstadoAna>;
      setEstado(detail);
    }

    window.addEventListener(EVENTO_ESTADO_ANA, reagir);
    return () => window.removeEventListener(EVENTO_ESTADO_ANA, reagir);
  }, []);

  const estadoVisual = ativando ? 'ativando' : estado === 'falando' ? 'respondendo' : estado;
  const esfera = `ana-esfera-${uid}`;
  const traco = `ana-traco-${uid}`;
  const faceta = `ana-faceta-${uid}`;
  const nucleo = `ana-nucleo-${uid}`;
  const brilho = `ana-brilho-${uid}`;
  const recorte = `ana-recorte-${uid}`;
  const cor = (v: string, padrao: string) => ({ stopColor: `var(${v}, ${padrao})` });

  return (
    <span
      className={`ana-avatar ana-avatar-${tamanho}`}
      data-estado={estadoVisual}
      aria-hidden="true"
    >
      <span className="ana-avatar-recorte">
        <svg className="ana-simbolo" viewBox="0 0 100 100" focusable="false">
          <defs>
            <radialGradient id={esfera} cx="50%" cy="40%" r="75%">
              <stop offset="0%" stopColor="#262b78" />
              <stop offset="55%" stopColor="#12153b" />
              <stop offset="100%" stopColor="#080a24" />
            </radialGradient>
            <linearGradient id={traco} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={cor('--holo-b', '#22d3ee')} />
              <stop offset="55%" style={cor('--holo-a', '#5b8cff')} />
              <stop offset="100%" stopColor="#c084fc" />
            </linearGradient>
            <linearGradient id={faceta} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={cor('--holo-b', '#22d3ee')} />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
            <radialGradient id={nucleo} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="30%" style={cor('--holo-b', '#22d3ee')} />
              <stop offset="100%" style={{ stopColor: 'var(--holo-a, #5b8cff)', stopOpacity: 0 }} />
            </radialGradient>
            <filter id={brilho} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2" />
            </filter>
            <clipPath id={recorte}>
              <circle cx="50" cy="50" r="49" />
            </clipPath>
          </defs>

          <circle cx="50" cy="50" r="50" fill={`url(#${esfera})`} />

          <g clipPath={`url(#${recorte})`}>
            <path
              className="ana-grade"
              d={GRADE}
              fill="none"
              stroke={`url(#${traco})`}
              strokeLinejoin="round"
              strokeOpacity="0.2"
              strokeWidth="0.45"
            />
          </g>
          <circle
            cx="50"
            cy="50"
            r="48.6"
            fill="none"
            stroke={`url(#${traco})`}
            strokeOpacity="0.6"
            strokeWidth="1"
          />

          <g className="ana-aro">
            <path
              d={ARO_EXTERNO}
              fill="none"
              stroke={`url(#${traco})`}
              strokeLinejoin="round"
              strokeOpacity="0.65"
              strokeWidth="0.7"
            />
            {PONTOS_ARO.map(([x, y], i) => (
              <circle
                key={`aro-${i}`}
                className="ana-ponto"
                cx={n2(x)}
                cy={n2(y)}
                r="1.3"
                fill="#ffffff"
                style={{ animationDelay: `${(i * 0.7).toFixed(1)}s` }}
              />
            ))}
          </g>

          <g className="ana-cristal">
            {FACETAS.map((d, i) => (
              <path
                key={`faceta-${i}`}
                className="ana-faceta"
                d={d}
                fill={`url(#${faceta})`}
                style={{ animationDelay: `${(i * 0.8).toFixed(1)}s` }}
              />
            ))}
            <g
              stroke={`url(#${traco})`}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.5"
              strokeWidth="0.7"
            >
              {RAIOS.map(([a, b], i) => (
                <line
                  key={`raio-${i}`}
                  x1={n2(a[0])}
                  y1={n2(a[1])}
                  x2={n2(b[0])}
                  y2={n2(b[1])}
                />
              ))}
            </g>
            <g
              fill="none"
              stroke={`url(#${traco})`}
              strokeLinejoin="round"
              strokeWidth="1.25"
            >
              <path d={TRIANGULO_A} />
              <path d={TRIANGULO_B} />
              <path d={HEXAGONO_INTERNO} strokeWidth="0.9" strokeOpacity="0.9" />
            </g>
            <g fill="none" strokeLinecap="round" strokeOpacity="0.9" strokeWidth="1.5" stroke="#e0f7ff">
              <path
                className="ana-pulso ana-pulso-a"
                d={TRIANGULO_A}
                pathLength="100"
                strokeDasharray="7 93"
              />
              <path
                className="ana-pulso ana-pulso-b"
                d={TRIANGULO_B}
                pathLength="100"
                strokeDasharray="7 93"
              />
            </g>
            {PONTOS_CRISTAL.map(([x, y], i) => (
              <circle
                key={`vertice-${i}`}
                className="ana-ponto"
                cx={n2(x)}
                cy={n2(y)}
                r={i < 6 ? '1.5' : '1'}
                fill="#ffffff"
                style={{ animationDelay: `${(i * 0.45).toFixed(2)}s` }}
              />
            ))}
          </g>

          <g className="ana-aro-menor">
            <path
              d={ARO_MENOR}
              fill="none"
              stroke="#ffffff"
              strokeDasharray="7 5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.8"
              strokeWidth="0.9"
            />
          </g>

          <g className="ana-olhar">
            <g className="ana-nucleo">
              <circle
                cx="50"
                cy="50"
                r="14"
                fill={`url(#${nucleo})`}
                filter={`url(#${brilho})`}
              />
              <path d={NUCLEO_HEX} fill="#ffffff" />
            </g>
          </g>
        </svg>
      </span>
    </span>
  );
}

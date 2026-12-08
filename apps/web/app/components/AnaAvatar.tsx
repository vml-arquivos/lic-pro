'use client';

import { useEffect, useId, useState } from 'react';
import { EVENTO_ESTADO_ANA, type EstadoAna } from '../ana/estado';

/**
 * Símbolo da Ana: um núcleo de IA (esfera escura, anéis em órbita e uma centelha no meio),
 * sem imagem de pessoa. As cores seguem --holo-a/--holo-b (mudam com o painel) e o símbolo
 * reage ao estado da conversa (parado, pensando, respondendo).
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
  const anel = `ana-anel-${uid}`;
  const nucleo = `ana-nucleo-${uid}`;
  const brilho = `ana-brilho-${uid}`;

  return (
    <span
      className={`ana-avatar ana-avatar-${tamanho}`}
      data-estado={estadoVisual}
      aria-hidden="true"
    >
      <span className="ana-avatar-recorte">
        <svg className="ana-simbolo" viewBox="0 0 100 100" focusable="false">
          <defs>
            <radialGradient id={esfera} cx="50%" cy="38%" r="75%">
              <stop offset="0%" stopColor="#2a2f7d" />
              <stop offset="55%" stopColor="#14173f" />
              <stop offset="100%" stopColor="#0a0c28" />
            </radialGradient>
            <linearGradient id={anel} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: 'var(--holo-b, #22d3ee)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--holo-a, #5b8cff)' }} />
            </linearGradient>
            <radialGradient id={nucleo} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" style={{ stopColor: 'var(--holo-b, #22d3ee)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--holo-a, #5b8cff)', stopOpacity: 0 }} />
            </radialGradient>
            <filter id={brilho} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2.2" />
            </filter>
          </defs>

          <circle cx="50" cy="50" r="50" fill={`url(#${esfera})`} />
          <circle
            cx="50"
            cy="50"
            r="48.6"
            fill="none"
            stroke={`url(#${anel})`}
            strokeOpacity="0.55"
            strokeWidth="1"
          />

          <g className="ana-anel ana-anel-externo">
            <circle
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke={`url(#${anel})`}
              strokeDasharray="2 5.2"
              strokeLinecap="round"
              strokeOpacity="0.75"
              strokeWidth="1.3"
            />
            <circle cx="12.4" cy="36.3" r="1.7" fill="#ffffff" fillOpacity="0.85" />
            <circle cx="87.6" cy="63.7" r="1.7" fill="#ffffff" fillOpacity="0.85" />
          </g>

          <g className="ana-anel ana-anel-medio">
            <circle
              cx="50"
              cy="50"
              r="30"
              fill="none"
              stroke={`url(#${anel})`}
              strokeOpacity="0.85"
              strokeWidth="1"
            />
            <g stroke={`url(#${anel})`} strokeOpacity="0.55" strokeWidth="0.8">
              <line x1="65" y1="24" x2="50" y2="50" />
              <line x1="65" y1="76" x2="50" y2="50" />
              <line x1="20" y1="50" x2="50" y2="50" />
            </g>
            <g fill="#ffffff">
              <circle cx="65" cy="24" r="2.7" />
              <circle cx="65" cy="76" r="2.7" />
              <circle cx="20" cy="50" r="2.7" />
            </g>
          </g>

          <g className="ana-anel ana-anel-interno">
            <circle
              cx="50"
              cy="50"
              r="20"
              fill="none"
              stroke={`url(#${anel})`}
              strokeDasharray="22 14"
              strokeLinecap="round"
              strokeWidth="1.6"
            />
          </g>

          <g className="ana-olhar">
            <g className="ana-nucleo">
              <circle
                cx="50"
                cy="50"
                r="15"
                fill={`url(#${nucleo})`}
                filter={`url(#${brilho})`}
              />
              <path
                d="M50 39 Q51.6 48.4 61 50 Q51.6 51.6 50 61 Q48.4 51.6 39 50 Q48.4 48.4 50 39 Z"
                fill="#ffffff"
              />
            </g>
          </g>
        </svg>
      </span>
    </span>
  );
}

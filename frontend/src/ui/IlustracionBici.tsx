/** Ilustración vectorial de la bicicleta eléctrica BikeGo; no representa una fotografía de una unidad concreta. */
export default function IlustracionBici({ className = '' }: { className?: string }) {
  return (
    <svg className={`ilustracion-bici ${className}`} viewBox="0 0 220 130" fill="none" aria-hidden="true">
      <ellipse cx="110" cy="121" rx="92" ry="5" fill="currentColor" opacity=".08" />
      <g stroke="var(--ilus-trazo, #10241B)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="50" cy="88" r="30" />
        <circle cx="170" cy="88" r="30" />
      </g>
      <g stroke="var(--ilus-trazo, #10241B)" strokeWidth="1.6" opacity=".35">
        <circle cx="50" cy="88" r="20" /><circle cx="170" cy="88" r="20" />
      </g>
      <g stroke="var(--ilus-cuadro, #1B4D3A)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M50 88 82 48h58" />
        <path d="M82 48 104 88h-54" />
        <path d="M104 88 140 48" />
        <path d="M140 48 170 88" />
        <path d="M140 48 132 26" />
        <path d="M82 48 76 34" />
      </g>
      <rect x="88" y="54" width="34" height="14" rx="5" transform="rotate(-48 105 61)" fill="var(--ilus-bateria, #C6F432)" stroke="#10241B" strokeWidth="2" />
      <path d="M66 32h22" stroke="#10241B" strokeWidth="6" strokeLinecap="round" />
      <path d="M124 24c6-3 14-3 20 0" stroke="#10241B" strokeWidth="5" strokeLinecap="round" />
      <circle cx="104" cy="88" r="6" fill="#10241B" />
      <circle cx="50" cy="88" r="4" fill="#10241B" /><circle cx="170" cy="88" r="4" fill="#10241B" />
      <path d="M150 34h8" stroke="var(--ilus-bateria, #C6F432)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

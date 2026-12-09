// componentes/IconoWhatsApp.jsx
// El globito de WhatsApp, para los botones de la pagina y del panel.

export default function IconoWhatsApp({ className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M9.3 7.6c-.3 0-.7.1-1 .5-.4.5-.9 1.2-.7 2.4.3 1.5 1.4 3.1 3.1 4.3 1.6 1.1 2.9 1.4 3.8 1.1.7-.2 1.3-.8 1.5-1.4.1-.4 0-.7-.3-.9l-1.5-.8c-.3-.2-.7-.1-.9.2l-.5.6c-1.1-.5-2-1.3-2.6-2.4l.5-.6c.2-.3.3-.6.1-.9l-.7-1.6c-.1-.3-.4-.5-.8-.5z"
        fill="currentColor"
      />
    </svg>
  )
}

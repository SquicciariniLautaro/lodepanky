// componentes/Logo.jsx
// El logo de Lo de Panky en un circulo, con un aro fino como el del local.
// BASE_URL: el sitio puede vivir en una subcarpeta (GitHub Pages: /lodepanky/).

export default function Logo({ className = 'h-24 w-24' }) {
  return (
    <span className={`relative inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-carbon-600 ${className}`}>
      <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="Lo de Panky, Barbería Studio" className="h-full w-full object-cover" />
    </span>
  )
}

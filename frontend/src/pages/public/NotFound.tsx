import { Link } from 'react-router'
import { btnClass } from '../../components/ui'

export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-center py-32 text-center">
      <p className="font-serif text-8xl text-gold-400">404</p>
      <h1 className="mt-4 text-3xl text-ink-900">Página não encontrada</h1>
      <p className="mt-2 text-slate-600">O conteúdo que você procura não existe ou foi removido.</p>
      <Link to="/" className={btnClass('primary') + ' mt-8'}>
        Voltar ao início
      </Link>
    </div>
  )
}

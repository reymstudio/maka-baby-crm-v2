import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="glass-card max-w-md w-full p-8 text-center space-y-4">
        <h1 className="text-3xl font-bold text-main">Página no encontrada</h1>
        <p className="text-sm text-muted">
          La ruta que buscas no existe o fue movida dentro de MÄKA Baby CRM.
        </p>
        <Link href="/dashboard" className="btn btn-primary inline-flex justify-center">
          Volver al Dashboard
        </Link>
      </div>
    </main>
  );
}

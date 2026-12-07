"use client";

export default function GlobalError({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="es">
      <body className="min-h-screen flex items-center justify-center bg-[#FBF9F4] text-[#31332E] p-6 font-sans">
        <div
          role="alert"
          className="bg-white border border-[#8E9692] rounded-3xl max-w-md w-full p-8 text-center space-y-4 shadow-lg"
        >
          <h2 className="text-2xl font-bold">Error crítico de aplicación</h2>
          <p className="text-sm text-[#59605C]">
            No fue posible inicializar la interfaz principal. Por favor intenta recargar.
          </p>
          <button
            type="button"
            onClick={() => unstable_retry()}
            className="px-6 py-3 rounded-xl bg-[#8B4E47] text-white font-semibold text-sm"
          >
            Reintentar carga
          </button>
        </div>
      </body>
    </html>
  );
}

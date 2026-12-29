"use client";

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { APP_CONFIG } from '@/config/app.config';
import type { Client, CompanyProfile, Sale } from '@/types';
import { formatCurrency, formatDateSimple } from '@/lib/utils';

interface PrintViewProps {
  sale: Sale;
  client: Client;
  type: 'invoice' | 'label';
  companyProfile?: CompanyProfile | null;
  onReady?: () => void;
}

export const PrintView = ({
  sale,
  client,
  type,
  companyProfile,
  onReady,
}: PrintViewProps) => {
  const readyFiredRef = useRef(false);
  const logoRef = useRef<HTMLImageElement | null>(null);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    readyFiredRef.current = false;
    const notifyReady = () => {
      if (readyFiredRef.current) return;
      readyFiredRef.current = true;
      onReadyRef.current?.();
    };

    const img = logoRef.current;
    if (img?.complete) {
      const frame = window.requestAnimationFrame(notifyReady);
      return () => window.cancelAnimationFrame(frame);
    }

    const fallbackTimer = window.setTimeout(notifyReady, 1500);
    return () => window.clearTimeout(fallbackTimer);
  }, [sale.id, type]);

  const handleLogoSettled = () => {
    if (readyFiredRef.current) return;
    readyFiredRef.current = true;
    onReadyRef.current?.();
  };
  const snap = sale.clientSnapshot;
  const resolvedName = client.name || snap?.name || sale.clientName || 'N/A';
  const resolvedCommercial = client.commercialName || snap?.commercialName || '';
  const resolvedNit = client.nit || snap?.nit || 'N/A';
  const resolvedPhone = client.phone || snap?.phone || 'N/A';
  const resolvedAddress = client.address || snap?.address || 'N/A';
  const resolvedComplemento = client.complemento || snap?.complemento || '';
  const resolvedBarrio = client.barrio || snap?.barrio || 'N/A';
  const resolvedDepartamento = client.departamento || snap?.departamento || 'N/A';
  const resolvedCiudad = client.ciudad || snap?.ciudad || 'N/A';

  const items = Array.isArray(sale.items) ? sale.items : [];
  const hasDiscount = typeof sale.discount === 'number' && sale.discount > 0;

  if (type === 'invoice') {
    return (
      <div
        id="print-area"
        data-print-mode="invoice"
        className="hidden print:block font-sans text-[#2d2d2d] bg-white mx-auto"
      >
        <div id="print-wrapper">
          <div className="w-full">
            <div className="flex justify-between items-center mb-14">
              <div className="w-[3.5cm]">
                <Image
                  ref={logoRef}
                  src="/logo.png"
                  alt="Logo MÄKA Baby"
                  width={160}
                  height={160}
                  unoptimized
                  priority
                  onLoad={handleLogoSettled}
                  onError={handleLogoSettled}
                  className="w-full h-auto"
                />
              </div>
              <div className="border-[1.5px] border-black py-4 px-6 text-center min-w-[5.5cm]">
                <div className="text-[10pt] tracking-[0.25em] uppercase mb-1.5 font-medium text-gray-700">
                  Factura de Venta
                </div>
                <div className="text-[19pt] font-black">N° {sale.saleNumber}</div>
              </div>
            </div>

            <div className="grid grid-cols-[58%_38%] gap-x-[4%] gap-y-3.5 mb-10 text-[11.5pt]">
              <div className="flex gap-2">
                <span className="font-bold text-gray-900 whitespace-nowrap min-w-[2.4cm]">
                  CLIENTE:
                </span>
                <span className="text-gray-800">
                  {resolvedCommercial ? `${resolvedCommercial} (${resolvedName})` : resolvedName}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="font-bold text-gray-900 whitespace-nowrap min-w-[2.4cm]">
                  FECHA:
                </span>
                <span className="text-gray-800">{formatDateSimple(sale.date)}</span>
              </div>

              <div className="flex gap-2">
                <span className="font-bold text-gray-900 whitespace-nowrap min-w-[2.4cm]">
                  NIT/CC:
                </span>
                <span className="text-gray-800">{resolvedNit}</span>
              </div>
              <div className="flex gap-2">
                <span className="font-bold text-gray-900 whitespace-nowrap min-w-[2.4cm]">
                  TEL:
                </span>
                <span className="text-gray-800">{resolvedPhone}</span>
              </div>

              <div className="flex gap-2">
                <span className="font-bold text-gray-900 whitespace-nowrap min-w-[2.4cm]">
                  DIR:
                </span>
                <span className="text-gray-800">
                  {resolvedAddress} {resolvedComplemento}
                </span>
              </div>
              <div className="flex gap-2">
                <span className="font-bold text-gray-900 whitespace-nowrap min-w-[2.4cm]">
                  BARRIO:
                </span>
                <span className="text-gray-800">{resolvedBarrio}</span>
              </div>

              <div className="flex gap-2">
                <span className="font-bold text-gray-900 whitespace-nowrap min-w-[2.4cm]">
                  DEPTO:
                </span>
                <span className="text-gray-800">{resolvedDepartamento}</span>
              </div>
              <div className="flex gap-2">
                <span className="font-bold text-gray-900 whitespace-nowrap min-w-[2.4cm]">
                  CIUDAD:
                </span>
                <span className="text-gray-800">{resolvedCiudad}</span>
              </div>
            </div>

            <div className="border-b-[2.5px] border-black mb-8" />

            <table className="w-full text-[11.5pt] border-collapse">
              <thead>
                <tr className="uppercase text-gray-900">
                  <th scope="col" className="pb-3 pr-4 text-left font-black tracking-widest">
                    Descripción
                  </th>
                  <th scope="col" className="pb-3 px-4 text-center font-black tracking-widest w-[2cm]">
                    Cant
                  </th>
                  <th
                    scope="col"
                    className="pb-3 px-4 text-right font-black tracking-widest w-[3.5cm] whitespace-nowrap"
                  >
                    Valor Unit
                  </th>
                  <th scope="col" className="pb-3 pl-4 text-right font-black tracking-widest w-[4cm]">
                    Total
                  </th>
                </tr>
                <tr>
                  <td colSpan={4} className="border-t-[4px] border-black pb-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => {
                  const price = item.price || 0;
                  return (
                    <tr key={item.id || idx} className="border-b border-gray-100">
                      <td className="py-4 pr-4 text-gray-800 font-medium">{item.description}</td>
                      <td className="py-4 px-4 text-center text-gray-800">{item.quantity}</td>
                      <td className="py-4 px-4 text-right text-gray-800">
                        {formatCurrency(price)}
                      </td>
                      <td className="py-4 pl-4 text-right font-bold text-gray-900">
                        {formatCurrency(item.quantity * price)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {sale.notes && (
              <div className="mt-8 text-[10.5pt] text-gray-700">
                <span className="font-bold text-gray-900">OBSERVACIONES: </span>
                {sale.notes}
              </div>
            )}

            <div className="mt-12 flex justify-end">
              <div className="w-[9cm] break-inside-avoid space-y-2">
                <div className="border-t-[4px] border-black mb-3" />
                {hasDiscount && (
                  <>
                    <div className="flex justify-between items-center px-2 text-[11.5pt]">
                      <span className="font-semibold text-gray-700 uppercase">Subtotal:</span>
                      <span className="font-semibold text-gray-900">
                        {formatCurrency(sale.subtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center px-2 text-[11.5pt]">
                      <span className="font-semibold text-gray-700 uppercase">Descuento:</span>
                      <span className="font-semibold text-gray-900">
                        -{formatCurrency(sale.discount)}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between items-center px-2">
                  <span className="font-black uppercase tracking-[0.2em] text-[13pt] text-gray-900">
                    Total:
                  </span>
                  <span className="font-black text-[19pt] text-gray-900">
                    {formatCurrency(sale.grandTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const senderName = companyProfile?.senderName || APP_CONFIG.name;
  const senderAddress1 = companyProfile?.addressLine1 || '';
  const senderAddress2 = companyProfile?.addressLine2 || '';
  const senderCity = companyProfile?.city || 'Bogotá D.C.';
  const senderPhone = companyProfile?.phone || '';

  const cityDept = [
    resolvedCiudad !== 'N/A' ? resolvedCiudad : '',
    resolvedDepartamento !== 'N/A' ? resolvedDepartamento : '',
  ]
    .filter(Boolean)
    .join(' - ');

  return (
    <div
      id="print-area"
      data-print-mode="label"
      className="hidden print:block font-sans text-[#4a4a4a] bg-white"
    >
      <div className="w-full min-h-[12.5cm] border-[3.5px] border-black rounded-[40px] pt-8 px-10 pb-8 bg-white flex flex-col justify-between gap-6">
        <div className="flex justify-between items-start gap-6 border-b-[3px] border-black pb-5">
          <div className="text-[12.5pt] leading-[1.35] font-medium text-[#4a4a4a]">
            <div className="font-bold text-gray-900 mb-0.5 uppercase tracking-wide text-[10pt]">
              Remitente
            </div>
            <div className="font-bold text-gray-800">{senderName}</div>
            {senderAddress1 && <div>{senderAddress1}</div>}
            {senderAddress2 && <div>{senderAddress2}</div>}
            <div>{senderCity}</div>
            {senderPhone && <div>Tel: {senderPhone}</div>}
          </div>

          <div className="w-[3.6cm] shrink-0">
            <Image
              ref={logoRef}
              src="/logo.png"
              alt="Logo MÄKA Baby"
              width={150}
              height={150}
              unoptimized
              priority
              onLoad={handleLogoSettled}
              onError={handleLogoSettled}
              className="w-full h-auto"
            />
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-1.5 px-4 break-words">
          <div className="text-[24pt] font-black text-gray-900 leading-tight max-w-full">
            {resolvedCommercial || resolvedName}
          </div>
          {resolvedCommercial && resolvedCommercial !== resolvedName && (
            <div className="text-[15pt] font-semibold text-gray-700">{resolvedName}</div>
          )}
          {resolvedAddress !== 'N/A' && (
            <div className="text-[16pt] font-medium text-gray-800">{resolvedAddress}</div>
          )}
          {resolvedComplemento && (
            <div className="text-[15pt] font-medium text-gray-700">{resolvedComplemento}</div>
          )}
          {resolvedBarrio !== 'N/A' && (
            <div className="text-[15pt] font-medium text-gray-700">{resolvedBarrio}</div>
          )}
          {cityDept && <div className="text-[16pt] font-bold text-gray-900">{cityDept}</div>}
          {resolvedPhone !== 'N/A' && (
            <div className="text-[16pt] font-medium text-gray-800">Tel: {resolvedPhone}</div>
          )}
        </div>
      </div>
    </div>
  );
};

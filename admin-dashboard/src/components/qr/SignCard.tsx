import { QRCodeSVG } from 'qrcode.react'
import type { QrTarget } from '@/lib/qr'

/**
 * One printed sign, matching the gate board design: indigo header, the
 * location's name, the QR code, the scan instruction, and a saffron footer.
 *
 * Dimensions are in millimetres rather than pixels so the on-screen preview is
 * the same size as the paper — six of these tile one A4 page exactly, and what
 * the admin approves on screen is what comes out of the printer.
 *
 * Error correction is level H (30% recoverable). These end up outdoors on a
 * 93-acre campus, where a sign will get rained on, sun-bleached and scuffed;
 * the extra redundancy costs a denser code and buys a scan that still works.
 */
export function SignCard({ target }: { target: QrTarget }) {
  return (
    <div className="qr-card flex flex-col overflow-hidden rounded-[3mm] border border-line bg-white">
      <div className="bg-indigo px-[4mm] py-[2.5mm] text-center">
        <p className="font-heading text-[3mm] font-semibold tracking-wide text-white">
          DEV SANSKRITI VISHWAVIDYALAYA
        </p>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-[2mm] px-[4mm] py-[3mm]">
        <p className="line-clamp-2 text-center font-heading text-[4.2mm] leading-tight font-semibold text-ink">
          {target.name}
        </p>

        <QRCodeSVG
          value={target.deepLink}
          level="H"
          marginSize={0}
          bgColor="#FFFFFF"
          fgColor="#241E5C"
          className="h-[36mm] w-[36mm]"
          title={`QR code for ${target.name}`}
        />

        <p className="text-center text-[2.6mm] leading-snug text-muted">
          Scan for information &amp; audio guide
        </p>
      </div>

      <div className="bg-saffron px-[4mm] py-[2mm] text-center">
        <p className="font-heading text-[3mm] font-semibold tracking-wide text-white">
          DSVV GPS
        </p>
      </div>
    </div>
  )
}

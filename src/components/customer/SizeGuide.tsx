import { useRef } from 'react';

// Pointure européenne = (longueur du pied + 1,5 cm) × 1,5.
const footCm = (eu: number) => (eu / 1.5 - 1.5).toFixed(1);

export default function SizeGuide({ sizes }: { sizes: string[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button onClick={() => dialog.current?.showModal()} className="relative text-[14px] font-normal text-[#555] after:absolute after:-inset-3">دليل المقاسات</button>
      <dialog ref={dialog} dir="rtl" onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        className="m-auto w-[min(92vw,360px)] rounded-[28px] p-0 backdrop:bg-black/50">
        <div className="p-6">
          <h2 className="text-[20px] font-bold">دليل المقاسات</h2>
          <p className="mt-2 text-[14px] leading-6 text-[#444]">ضع قدمك على ورقة، ثم قِس الطول من الكعب إلى أطول إصبع.</p>
          <table className="mt-4 w-full text-center text-[15px]">
            <thead><tr className="text-[13px] text-[#555]"><th className="py-2 font-semibold">المقاس</th><th className="py-2 font-semibold">طول القدم تقريبًا</th></tr></thead>
            <tbody>
              {sizes.map(s => <tr key={s} className="border-t border-[#EDE9F8]"><td className="py-2 font-bold">{s}</td><td className="py-2"><bdi dir="ltr">{footCm(Number(s))} cm</bdi></td></tr>)}
            </tbody>
          </table>
          <button onClick={() => dialog.current?.close()} className="tap pdp-main mt-5 w-full h-11 rounded-full font-semibold">فهمت</button>
        </div>
      </dialog>
    </>
  );
}

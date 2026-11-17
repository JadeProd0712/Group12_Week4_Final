import { site } from '@/config/site'
import { formatDate } from '@/lib/format'

/**
 * Print-only request slip (hidden on screen). The student prints it, gets each
 * signature on paper, then returns it to the Registrar — like the school's paper slip.
 * Plain black-on-white so it prints well on any printer.
 */
/** Plain-text version of an answer for printing. */
function printValue(row) {
  const v = row.value
  if (row.field_type === 'checkbox') return v ? 'Yes' : 'No'
  if (v && typeof v === 'object') return v.name ?? ''
  return v === null || v === undefined ? '' : String(v)
}

export default function PrintableSlip({ request: r }) {
  const rows = (r.answer_rows ?? []).map((row) => ({ label: row.label, value: printValue(row) })).filter((row) => row.value)
  return (
    <section className="hidden bg-white p-8 text-[13px] text-black print:block">
      <header className="flex items-start justify-between border-b-2 border-black pb-3">
        <div>
          <p className="text-lg font-bold">{site.school}</p>
          <p>{site.office} · {site.name} Request Slip</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold">{r.reference}</p>
          <p>Date: {formatDate(r.created_at)}</p>
        </div>
      </header>

      <h1 className="mt-4 text-base font-bold">{r.request_type_label} · {r.category_label}</h1>
      <table className="mt-2 w-full">
        <tbody>
          <tr>
            <td className="w-40 py-1 font-semibold">Student</td>
            <td>{r.student?.full_name} ({r.student?.student_id})</td>
          </tr>
          <tr>
            <td className="py-1 font-semibold">Program</td>
            <td>{r.student?.program}</td>
          </tr>
          <tr>
            <td className="py-1 align-top font-semibold">Documents</td>
            <td>{r.documents.map((d) => [d.name, d.copy_option, d.copies > 1 ? `${d.copies} copies` : null].filter(Boolean).join(', ')).join('; ')}</td>
          </tr>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="py-1 align-top font-semibold">{row.label}</td>
              <td className="whitespace-pre-line">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-5 font-bold">Clearance: please secure the following</h2>
      <table className="mt-2 w-full border border-black">
        <tbody>
          {r.items.map((item) => (
            <tr key={item.id} className="border-b border-black">
              <td className="p-2">
                {item.label}
                {!item.required && ' (if applicable)'}
                <span className="block text-[11px]">{item.issued_by}</span>
              </td>
              <td className="w-56 p-2 align-bottom">
                <span className="block border-b border-black pt-6" />
                <span className="text-[11px]">Signature / date received</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-6 text-[11px]">Return this signed slip to the {site.office}. Track your status online at {site.name}.</p>
    </section>
  )
}

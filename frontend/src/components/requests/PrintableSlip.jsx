import { site } from '@/config/site'
import { formatDate } from '@/lib/format'
import { requestDetailRows } from './RequestParts'

/**
 * Print-only request slip (hidden on screen). The student prints it, gets each
 * signature on paper, then returns it to the Registrar — like the school's paper slip.
 * Plain black-on-white so it prints well on any printer.
 */
export default function PrintableSlip({ request: r, options }) {
  const rows = requestDetailRows(r, options).filter((row) => row.value && typeof row.value === 'string')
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
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="py-1 align-top font-semibold">{row.label}</td>
              <td>{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {r.request_type === 'GRADUATION_APPLICATION' && r.details?.subjects?.length > 0 && (
        <>
          <h2 className="mt-5 font-bold">Subjects enrolled this semester (instructor signs)</h2>
          <table className="mt-2 w-full border border-black">
            <thead>
              <tr className="border-b border-black text-left">
                <th className="p-1.5">Code</th>
                <th className="p-1.5">Units</th>
                <th className="p-1.5">Instructor</th>
                <th className="w-48 p-1.5">Signature</th>
              </tr>
            </thead>
            <tbody>
              {r.details.subjects.map((s, i) => (
                <tr key={i} className="border-b border-black">
                  <td className="p-1.5">{s.code}</td>
                  <td className="p-1.5">{s.units}</td>
                  <td className="p-1.5">{s.instructor}</td>
                  <td className="p-1.5" />
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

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

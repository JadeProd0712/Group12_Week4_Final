import { createElement } from 'react'
import { DOC_ICONS } from '@/config/docIcons'
import { FileText } from 'lucide-react'

/** A document type's icon by NAME (as stored in the database), e.g. <DocIcon name="ScrollText" className="size-5" />. */
export default function DocIcon({ name, ...props }) {
  return createElement(DOC_ICONS[name] ?? FileText, { 'aria-hidden': true, ...props })
}

import { Breadcrumbs } from '@/components/breadcrumbs';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { MaterialForm } from './material-form';

export const metadata: Metadata = { title: 'Add material · MockTalk' };

export default function NewMaterialPage() {
   return (
      <>
         <Breadcrumbs
            breadcrumbs={[
               { title: 'Materials', href: '/materials' },
               { title: 'Add material' },
            ]}
         />
         <PageHeader
            title="Add study material"
            description="Upload a file or paste text. You can fix extraction mistakes afterwards."
         />

         <MaterialForm />
      </>
   );
}

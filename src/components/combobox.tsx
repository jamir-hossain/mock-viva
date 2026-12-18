'use client';

import {
   ComboboxContent,
   ComboboxEmpty,
   ComboboxInput,
   ComboboxItem,
   ComboboxList,
   Combobox as ComboboxRoot,
} from '@/components/ui/combobox';
import { useState } from 'react';

export type ComboboxOption = { label: string; value: string };

type Props = {
   /** Every choice. The user can type to filter them. */
   data: ComboboxOption[];
   placeholder: string;
   /** Called when the user picks an item. */
   onSelect?: (selected: ComboboxOption) => void;
   /** The `value` of the item that starts selected. */
   defaultValue?: string;
   /** Renders a hidden input with the selected value, so the field works in a plain <form>. */
   name?: string;
   id?: string;
   disabled?: boolean;
   /** Shown when the typed text matches nothing. */
   emptyText?: string;
   className?: string;
   /** Empty the box after a pick: use it when picked items are shown in a list elsewhere (multi-select). */
   clearOnSelect?: boolean;
};

/**
 * A searchable dropdown for a form field with many choices (a native <select> or the shadcn dropdown
 * is hard to scan past about ten items). Same API as the Combobox in the know-desk project:
 * `data` is `{ label, value }[]`, and `name` makes it submit like any other form control.
 */
export function Combobox({
   data,
   placeholder,
   onSelect,
   defaultValue,
   name,
   id,
   disabled,
   emptyText = 'No match found.',
   className,
   clearOnSelect,
}: Props) {
   const [selected, setSelected] = useState<ComboboxOption | null>(
      () => data.find((item) => item.value === defaultValue) ?? null,
   );

   return (
      <>
         <ComboboxRoot
            items={data}
            value={selected}
            onValueChange={(item) => {
               setSelected(clearOnSelect ? null : item);
               if (item) onSelect?.(item);
            }}
            itemToStringLabel={(item) => item.label}
            isItemEqualToValue={(a, b) => a.value === b.value}
            disabled={disabled}
         >
            <ComboboxInput
               id={id}
               placeholder={placeholder}
               disabled={disabled}
               className={className}
            />
            <ComboboxContent>
               <ComboboxEmpty>{emptyText}</ComboboxEmpty>
               <ComboboxList>
                  {(item: ComboboxOption) => (
                     <ComboboxItem key={item.value} value={item}>
                        {item.label}
                     </ComboboxItem>
                  )}
               </ComboboxList>
            </ComboboxContent>
         </ComboboxRoot>
         {name ? (
            <input type="hidden" name={name} value={selected?.value ?? ''} />
         ) : null}
      </>
   );
}

import type { Ref } from 'react'
import { Controller, useFormContext } from 'react-hook-form'

import { Card, CardContent } from '@/components/ui/card'
import { FieldLegend, FieldSet } from '@/components/ui/field'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  BLOOD_TYPE_LABELS,
  BLOOD_TYPES,
  PATIENT_STATUS_LABELS,
  PATIENT_STATUSES,
} from '@/lib/patients/options'
import type { PatientFormValues } from '@/lib/patients/patient-form-schema'

import { describedBy } from './described-by'
import { FormField } from './form-field'
import { type LabelListHandle, LabelListInput } from './label-list-input'

interface MedicalSectionProps {
  conditionsRef: Ref<LabelListHandle>
  allergiesRef: Ref<LabelListHandle>
}

/** Point both RHF (focus on error) and the form (commit on submit) at the input. */
function mergeRefs<T>(...refs: (Ref<T> | undefined)[]) {
  return (value: T | null) => {
    for (const ref of refs) {
      if (typeof ref === 'function') ref(value)
      else if (ref) ref.current = value
    }
  }
}

export function MedicalSection({ conditionsRef, allergiesRef }: MedicalSectionProps) {
  const {
    control,
    formState: { errors },
  } = useFormContext<PatientFormValues>()

  return (
    <Card>
      <CardContent>
        <FieldSet>
          <FieldLegend>Medical information</FieldLegend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6">
            <FormField id="blood_type" label="Blood type" error={errors.blood_type}>
              <Controller
                control={control}
                name="blood_type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="blood_type"
                      ref={field.ref}
                      onBlur={field.onBlur}
                      className="w-40"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BLOOD_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {BLOOD_TYPE_LABELS[type]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <FieldSet className="gap-3">
                  <FieldLegend variant="label" className="mb-0">
                    Status
                  </FieldLegend>
                  <RadioGroup
                    ref={field.ref}
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    className="flex gap-6"
                    aria-describedby="status-description"
                  >
                    {PATIENT_STATUSES.map((status) => (
                      <div key={status} className="flex items-center gap-2">
                        <RadioGroupItem value={status} id={`status-${status}`} />
                        <Label htmlFor={`status-${status}`} className="font-normal">
                          {PATIENT_STATUS_LABELS[status]}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  <p id="status-description" className="text-sm text-muted-foreground">
                    Inactive patients stay in the record and can be filtered from the list.
                  </p>
                </FieldSet>
              )}
            />

            {(
              [
                ['conditions', 'Conditions', conditionsRef, 'e.g. Hypertension'],
                ['allergies', 'Allergies', allergiesRef, 'e.g. Penicillin'],
              ] as const
            ).map(([name, label, handleRef, example]) => (
              <FormField
                key={name}
                id={name}
                label={label}
                description={
                  name === 'allergies'
                    ? "Optional. Press Enter to add each one. Allergies show in the patient's header."
                    : 'Optional. Press Enter to add each one.'
                }
                error={errors[name] as Parameters<typeof FormField>[0]['error']}
                className="col-span-2"
              >
                <Controller
                  control={control}
                  name={name}
                  render={({ field }) => (
                    <LabelListInput
                      id={name}
                      ref={mergeRefs(field.ref, handleRef)}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      listLabel={`Added ${label.toLowerCase()}`}
                      placeholder={`Type and press Enter (${example})`}
                      invalid={Boolean(errors[name])}
                      describedBy={describedBy(name, { description: true, error: errors[name] })}
                    />
                  )}
                />
              </FormField>
            ))}
          </div>
        </FieldSet>
      </CardContent>
    </Card>
  )
}

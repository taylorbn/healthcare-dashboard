import { Controller, useFormContext } from 'react-hook-form'

import { Card, CardContent } from '@/components/ui/card'
import { FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { US_STATE_NAMES, US_STATES } from '@/lib/patients/options'
import {
  dateOfBirthBounds,
  formatPhone,
  type PatientFormValues,
} from '@/lib/patients/patient-form-schema'

import { describedBy } from './described-by'
import { FormField } from './form-field'

export function PersonalSection() {
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = useFormContext<PatientFormValues>()
  const dobBounds = dateOfBirthBounds()

  /** Text input props: registration plus the accessibility wiring. */
  const text = (name: keyof PatientFormValues, options: { description?: boolean } = {}) => ({
    id: name,
    'aria-invalid': Boolean(errors[name]) || undefined,
    'aria-describedby': describedBy(name, { ...options, error: errors[name] }),
  })

  return (
    <Card>
      <CardContent>
        <FieldSet>
          <FieldLegend>Personal information</FieldLegend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6">
            <FormField id="first_name" label="First name" error={errors.first_name}>
              <Input {...register('first_name')} {...text('first_name')} autoComplete="off" />
            </FormField>
            <FormField id="last_name" label="Last name" error={errors.last_name}>
              <Input {...register('last_name')} {...text('last_name')} autoComplete="off" />
            </FormField>

            <FormField id="date_of_birth" label="Date of birth" error={errors.date_of_birth}>
              <Input
                type="date"
                min={dobBounds.min}
                max={dobBounds.max}
                className="w-48"
                {...register('date_of_birth')}
                {...text('date_of_birth')}
              />
            </FormField>
            <div aria-hidden />

            <FormField
              id="phone"
              label="Phone"
              description="US number, 10 digits"
              error={errors.phone}
            >
              <Input
                type="tel"
                autoComplete="off"
                {...register('phone', {
                  // Show the stored format once a valid number is entered.
                  onBlur: (event: React.FocusEvent<HTMLInputElement>) => {
                    const formatted = formatPhone(event.target.value)
                    if (formatted && formatted !== event.target.value) {
                      setValue('phone', formatted, { shouldDirty: true, shouldValidate: true })
                    }
                  },
                })}
                {...text('phone', { description: true })}
              />
            </FormField>
            <FormField id="email" label="Email" error={errors.email}>
              <Input type="email" autoComplete="off" {...register('email')} {...text('email')} />
            </FormField>

            <FormField
              id="address"
              label="Street address"
              error={errors.address}
              className="col-span-2"
            >
              <Input autoComplete="off" {...register('address')} {...text('address')} />
            </FormField>

            <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem] gap-x-4">
              <FormField id="city" label="City" error={errors.city}>
                <Input autoComplete="off" {...register('city')} {...text('city')} />
              </FormField>
              <FormField id="state" label="State" error={errors.state}>
                <Controller
                  control={control}
                  name="state"
                  render={({ field }) => (
                    <Select value={field.value ?? ''} onValueChange={field.onChange}>
                      <SelectTrigger
                        ref={field.ref}
                        onBlur={field.onBlur}
                        className="w-full"
                        {...text('state')}
                      >
                        <SelectValue placeholder="Select…" />
                      </SelectTrigger>
                      <SelectContent>
                        {US_STATES.map((code) => (
                          <SelectItem key={code} value={code}>
                            {code} — {US_STATE_NAMES[code]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
              <FormField id="zip_code" label="ZIP code" error={errors.zip_code}>
                <Input
                  autoComplete="off"
                  inputMode="numeric"
                  {...register('zip_code')}
                  {...text('zip_code')}
                />
              </FormField>
            </div>
          </div>
        </FieldSet>
      </CardContent>
    </Card>
  )
}

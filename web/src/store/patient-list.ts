import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import type { PatientListSearch } from '@/lib/patients/search-params'

interface PatientListState {
  /** The list's search/sort/page as last viewed, so "Back to patients" from a
   * patient returns there, even after a deep link with no list in history. */
  lastSearch: Partial<PatientListSearch>
  setLastSearch: (search: Partial<PatientListSearch>) => void
}

export const usePatientListStore = create<PatientListState>()(
  persist(
    (set) => ({
      lastSearch: {},
      setLastSearch: (lastSearch) => set({ lastSearch }),
    }),
    // Per tab, like browser history: a new tab starts from the default list.
    { name: 'patient-list', storage: createJSONStorage(() => sessionStorage) },
  ),
)

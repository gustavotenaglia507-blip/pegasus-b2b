import { createContext, useContext } from 'react'
import type { Resposta } from './api.ts'

export type Eu = Resposta<'eu'>
export const EuContexto = createContext<Eu | null>(null)
export const useEu = () => useContext(EuContexto)!

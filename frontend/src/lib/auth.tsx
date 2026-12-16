import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, type Me, type Role } from './api'

const RANK: Record<Role, number> = { MEMBER: 0, ADMIN: 1, SUPER_ADMIN: 2 }

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api.get<Me>('/auth/me')
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null
        throw e
      }
    },
    staleTime: 60_000,
  })
}

export function hasRole(me: Me | null | undefined, min: Role) {
  return !!me && RANK[me.role] >= RANK[min]
}

export function useLogout() {
  const qc = useQueryClient()
  return async () => {
    await api.post('/auth/logout')
    qc.setQueryData(['me'], null)
    qc.removeQueries({ predicate: (q) => q.queryKey[0] === 'admin' })
  }
}

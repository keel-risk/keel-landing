// One hook per Keel endpoint. Each returns loading / error / success state with
// the body and the X-Keel headers, and aborts its request on unmount.
import {
  getAssetDepth,
  getAssetHistory,
  getExposures,
  getHealth,
  getMethodology,
  getSignalFeed,
  listAssets,
} from '@/lib/api/client'
import type { AssetsQuery, DepthQuery, HistoryQuery } from '@/lib/api/types'
import { useKeelRequest } from './useKeelRequest'

export function useKeelHealth() {
  return useKeelRequest('health', (signal) => getHealth({ signal }))
}

export function useKeelMethodology() {
  return useKeelRequest('methodology', (signal) => getMethodology({ signal }))
}

export function useKeelAssets(query: AssetsQuery = {}) {
  return useKeelRequest(`assets ${JSON.stringify(query)}`, (signal) => listAssets(query, { signal }))
}

export function useKeelExposures() {
  return useKeelRequest('exposures', (signal) => getExposures({ signal }))
}

/** Idle while `enabled` is false (mock mode has no feed). */
export function useKeelSignalFeed(enabled = true) {
  return useKeelRequest(enabled ? 'feed' : null, (signal) => getSignalFeed({ signal }))
}

/** Idle while `assetId` is null. */
export function useKeelDepth(assetId: string | null, query: DepthQuery = {}) {
  return useKeelRequest(assetId === null ? null : `depth ${assetId} ${JSON.stringify(query)}`, (signal) =>
    getAssetDepth(assetId!, query, { signal }),
  )
}

/** Idle while `assetId` is null. */
export function useKeelHistory(assetId: string | null, query: HistoryQuery = {}) {
  return useKeelRequest(assetId === null ? null : `history ${assetId} ${JSON.stringify(query)}`, (signal) =>
    getAssetHistory(assetId!, query, { signal }),
  )
}

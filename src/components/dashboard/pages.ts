// The dashboard's pages. The sidebar reads this list, so a page is added in one place.
export const DASHBOARD_PAGES = [
  { to: '/assets', label: 'Assets' },
  { to: '/exposures', label: 'Lending exposure' },
  { to: '/blend', label: 'Blend case study' },
  { to: '/feed', label: 'Feed' },
  { to: '/methodology', label: 'Methodology' },
  { to: '/mcp', label: 'MCP access' },
] as const

/** Where "Check an asset" goes from the landing page. */
export const ASSETS_HOME = '/assets'

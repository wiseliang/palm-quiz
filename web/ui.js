const paths={
 book:'<path d="M3 5.5c3.2-1.1 6.3-.8 9 1v14c-2.7-1.8-5.8-2.1-9-1V5.5Zm18 0c-3.2-1.1-6.3-.8-9 1v14c2.7-1.8 5.8-2.1 9-1V5.5Z"/><path d="M6 9h3m6 0h3M6 12h3m6 0h3"/>',
 review:'<path d="M4 8a8 8 0 1 1-1 7M4 3v5h5"/><path d="m9 12 2 2 4-4"/>',
 chat:'<path d="M20 15.5a3 3 0 0 1-3 3H8l-5 3v-15a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v9Z"/><path d="M7 8h9M7 12h6"/>',
 profile:'<circle cx="12" cy="8" r="3.5"/><path d="M4.5 21v-2a7.5 7.5 0 0 1 15 0v2"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',back:'<path d="m14 5-7 7 7 7"/>',chevron:'<path d="m9 5 7 7-7 7"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',refresh:'<path d="M20 9a8 8 0 0 0-14-4L3 8m0-5v5h5M4 15a8 8 0 0 0 14 4l3-3m0 5v-5h-5"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
 bookmark:'<path d="M6 3h12v18l-6-4-6 4V3Z"/><path d="M9 7h6m-6 4h4"/>',
 order:'<path d="M9 5h12M9 12h12M9 19h12M3 4h1v3M3 11h2l-2 3h2M3 18h2v3H3"/>',
 random:'<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-2 4-4M14 8c1-1 2-2 4-2h3m-4-4 4 4-4 4"/>',
 chapter:'<path d="M4 5h7l2 3h7v12H4V5Z"/><path d="M8 12h8m-8 4h5"/>',
 exam:'<path d="M7 4H4v17h16V4h-3M8 2h8v5H8V2Z"/><path d="m8 13 2 2 5-5M8 18h8"/>',
 wrong:'<path d="M5 3h14v18H5V3Zm3 5h8m-8 4h5"/><path d="m9 16 4 4m0-4-4 4"/>',
 favorite:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
 cloud:'<path d="M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13-1 5 5 0 0 1 0 10h-1M12 21V11m-4 4 4-4 4 4"/>',
 settings:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
 empty:'<path d="M5 4h11l3 3v14H5V4Zm11 0v4h3M8 12h8m-8 4h5"/>',
 spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
 check:'<path d="m4 12 5 5L20 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'
};
export function icon(name,size=22){return `<svg class="ui-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]??paths.book}</svg>`;}
export function brandMark(){return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M7 6h9c5 0 9 3 9 8v12H15c-5 0-8-3-8-7V6Z" fill="currentColor"/><path d="M11 11h5c3 0 5 2 5 5v5h-6c-2.5 0-4-1.6-4-4v-6Z" stroke="#fffaf3" stroke-width="1.8"/><path d="M16 11v10" stroke="#fffaf3" stroke-width="1.8"/></svg>';}

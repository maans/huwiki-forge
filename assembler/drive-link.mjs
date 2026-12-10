// Test webapp; expose its links only in the explicit Forge acceptance preview.
export const DOCK_TEST_URL='https://script.google.com/macros/s/AKfycby1I6fD1cLMmTQEXRMXtnTklwayjyPPINA1wf2szSwoJUsAnwPKbXwMOqvxOWgECB2V/exec';
export function editionDriveUrl(editionId,language='da') {
 if(!/^[a-z0-9][a-z0-9-]{0,99}$/.test(editionId))throw Error('Invalid Edition');
 const url=new URL(DOCK_TEST_URL);
 url.searchParams.set('create','forge');url.searchParams.set('edition',editionId);url.searchParams.set('lang',language==='en'?'en':'da');
 return url.href;
}

import {labs} from '../../../packages/contracts/src/labs.ts';

// Built-in projects retain their original keys. A separate project can reuse
// the same ordered checks by prefixing its lab keys with the template slug.
export function resolveLab(slug:string, key:string) {
 if (slug==='portfolio'||labs.some(l=>l.slug===slug)) return {slug,key};
 const template=['portfolio',...labs.map(l=>l.slug)].find(name=>key.startsWith(name+'-'));
 return template ? {slug:template,key:key.slice(template.length+1)} : {slug,key};
}

export async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const res=await fetch('/api/v1'+path,{method,credentials:'same-origin',headers:{'x-bnb-request':'1',...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 if(res.status===204)return undefined as T;
 if(!(res.headers.get('content-type')??'').includes('application/json'))throw new Error('Account service is not available yet.');
 const result=await res.json();if(!res.ok)throw new Error(result.error?.message??'Request failed.');return result.data as T;
}

import { expect, test } from 'bun:test';
import { createPhotoResolver } from './photos';
const base='https://gateway.example/places/v1';
const key='test-only-private-key';
const headers=()=>({'X-Connection-Api-Key':key});
test('private credentials stay in request headers, not returned photo links',async()=>{
  const resolver=createPhotoResolver(base,headers,()=>[key],async (url,init)=>{
    expect(String(url)).toBe(`${base}/places/place/photos/photo/media?maxWidthPx=400&skipHttpRedirect=true`);
    expect(String(url)).not.toContain(key);
    expect((init?.headers as Record<string,string>)['X-Connection-Api-Key']).toBe(key);
    return new Response(JSON.stringify({photoUri:'https://lh3.googleusercontent.com/public-photo'}));
  });
  expect(await resolver('places/place/photos/photo')).toBe('https://lh3.googleusercontent.com/public-photo');
});
test('rejects an upstream link that contains a private key',async()=>{
  const resolver=createPhotoResolver(base,headers,()=>[key],async()=>new Response(JSON.stringify({photoUri:'https://example.com/photo?token=test-only-private-key'})));
  expect(await resolver('places/place/photos/photo')).toBeNull();
});

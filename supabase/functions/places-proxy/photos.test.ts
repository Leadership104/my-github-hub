import { expect, test } from 'bun:test';
import { createPhotoResolver } from './photos';
test('private credentials stay in request headers, not returned photo links',async()=>{
  const key='test-only-private-key';
  const resolver=createPhotoResolver(()=>key,async (url,init)=>{
    expect(String(url)).not.toContain(key);
    expect((init?.headers as Record<string,string>)['X-Goog-Api-Key']).toBe(key);
    return new Response(JSON.stringify({photoUri:'https://lh3.googleusercontent.com/public-photo'}));
  });
  expect(await resolver('places/place/photos/photo')).toBe('https://lh3.googleusercontent.com/public-photo');
});
test('rejects an upstream link that contains a private key',async()=>{
  const resolver=createPhotoResolver(()=>'test-only-private-key',async()=>new Response(JSON.stringify({photoUri:'https://example.com/photo?key=test-only-private-key'})));
  expect(await resolver('places/place/photos/photo')).toBeNull();
});

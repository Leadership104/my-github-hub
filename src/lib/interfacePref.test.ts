/// <reference types="bun" />
import { afterEach, expect, test } from 'bun:test';
import { getInterface, setInterface, INTERFACE_EVENT } from './interfacePref';
const original = globalThis.window;
afterEach(()=>{Object.defineProperty(globalThis,'window',{value:original,configurable:true});});
function fakeWindow() {
  const storage = new Map<string,string>(); const events:string[]=[];
  Object.defineProperty(globalThis,'window',{value:{localStorage:{getItem:(k:string)=>storage.get(k)||null,setItem:(k:string,v:string)=>storage.set(k,v)},dispatchEvent:(e:Event)=>events.push(e.type)},configurable:true});
  return {storage,events};
}
test('current look is the default',()=>{fakeWindow();expect(getInterface()).toBe('classic');});
test('guests can switch and persist the Wander Guide preference without an account',()=>{const {events}=fakeWindow();setInterface('wander');expect(getInterface()).toBe('wander');expect(events).toContain(INTERFACE_EVENT);setInterface('classic');expect(getInterface()).toBe('classic');});

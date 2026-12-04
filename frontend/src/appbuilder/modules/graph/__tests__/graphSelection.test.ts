import {graphSelectionScope,graphNodeSelection} from '../graphSelection';
afterEach(()=>{delete (window as any).appBuilderRecordSelections;delete (window as any).capiscoSelectedRow});
test('an edge-row selection leaves the primary record and native globals intact',()=>{
 const primary={request:'original'};(window as any).capiscoSelectedRow=primary;
 const originalConstructor=window.constructor;
 const scope=graphSelectionScope('graph','constructor');scope.select({ref:'p1'});
 expect((window as any).capiscoSelectedRow).toBe(primary);expect(window.constructor).toBe(originalConstructor);
 expect((window as any).appBuilderRecordSelections.constructor).toEqual({ref:'p1'});
 scope.clear();expect(Object.keys((window as any).appBuilderRecordSelections)).toEqual([]);
});
test('changing subject clears the previous edge row and notifies detail consumers',()=>{
 const events:any[]=[];const listener=(e:Event)=>events.push((e as CustomEvent).detail);
 document.addEventListener('appbuilder-record-selected',listener);
 const scope=graphSelectionScope('graph','edgeSelection');scope.select({ref:'p1'});scope.clear();
 document.removeEventListener('appbuilder-record-selected',listener);
 expect(events.map(e=>e.data)).toEqual([{ref:'p1'},null]);
});
test('an unmount cannot erase the selection of a newer graph instance',()=>{
 const old=graphSelectionScope('old','ref'),fresh=graphSelectionScope('new','ref');
 old.select({ref:'old'});fresh.select({ref:'new'});old.clear();
 expect((window as any).appBuilderRecordSelections.ref).toEqual({ref:'new'});
});

test("a node never inherits the data of its first incident relationship in per-row edge mode",()=>{
 const row=graphNodeSelection({id:"warehouse",label:"Warehouse",degree:2,data:{shipment_id:"edge-row"}},true);
 expect(row).not.toHaveProperty("shipment_id");expect(row.nodeLabel).toBe("Warehouse");
});

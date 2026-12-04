import {graphGroupSlot,graphGroupReference} from '../graphGroups';
test('type colour does not depend on the current filtered group list',()=>{
 const before=graphGroupSlot('BUILD_SERVER',8);expect(graphGroupSlot('PERSON',8)).toBeGreaterThanOrEqual(0);
 expect(graphGroupSlot('BUILD_SERVER',8)).toBe(before);
});
test('central reference aliases supply controlled labels and safe colours',()=>{
 const items:any=[{sourceValue:'PERSON',sourceValues:['Employee'],textValue:'t:entity.person',iconColor:'#257c99',isActive:true}];
 expect(graphGroupReference('Employee',items)).toEqual({label:'t:entity.person',controlled:true,color:'#257c99'});
 items[0].iconColor='url(https://invalid)';expect(graphGroupReference('PERSON',items).color).toBeUndefined();
 items[0].isActive=false;expect(graphGroupReference('PERSON',items).controlled).toBe(false);
});

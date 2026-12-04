import MappingListService from './MappingListService';
import {forgetMappingLists,loadRequiredMappingItems} from './mappingListCache';
afterEach(()=>{vi.restoreAllMocks();forgetMappingLists()});
test('required references report transport failure instead of an empty codebook',async()=>{
 vi.spyOn(console,'warn').mockImplementation(()=>{});
 vi.spyOn(MappingListService,'getMappingListById').mockRejectedValue(new Error('test-unavailable'));
 await expect(loadRequiredMappingItems('321')).rejects.toThrow('Required reference list unavailable');
});
test('an actual empty reference list remains a valid response',async()=>{
 vi.spyOn(MappingListService,'getMappingListById').mockResolvedValue({id:321,items:[]} as any);
 await expect(loadRequiredMappingItems('321')).resolves.toEqual([]);
});

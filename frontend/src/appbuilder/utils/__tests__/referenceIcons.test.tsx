import React from 'react';
import {render} from '@testing-library/react';
import {AppIcon,LEGACY_REFERENCE_ICONS,resolveIcon} from '../AppIcon';
import {ICON_CATALOG} from '../../modules/aggrid/shared/iconCatalog';
test.each(Object.keys(LEGACY_REFERENCE_ICONS))('legacy vocabulary icon %s renders without changing old consumers',name=>{
 const raw=`far fa-${name}`;expect(resolveIcon(raw).Component).toBeNull();
 const {container}=render(<AppIcon icon={raw} legacyAliases/>);expect(container.querySelector('svg')).not.toBeNull();
});
test('unknown icons stay absent and Lucide forwardRef icons are discoverable',()=>{
 const {container}=render(<AppIcon icon="unknown-reference-spec" legacyAliases/>);
 expect(container.querySelector('svg')).toBeNull();
 expect(ICON_CATALOG.CreditCard).toBeTypeOf('function');
});

import React from 'react';
import {render,screen} from '@testing-library/react';
import {ChartFrame} from '../ChartFrame';
const theme:any={ink:{muted:'#666',secondary:'#666'},status:{critical:'#a00'},grid:'#ddd',surface:'#fff'};
it('shows loading rather than No value and shows a query failure rather than empty',()=>{
 const ui=render(<ChartFrame theme={theme} title="KPI" loading empty emptyText="No value"><span>child</span></ChartFrame>);
 expect(screen.getByRole('status')).toHaveTextContent(/Loading/);expect(screen.queryByText('No value')).toBeNull();
 ui.rerender(<ChartFrame theme={theme} title="KPI" error="Query timed out" empty emptyText="No value"><span>child</span></ChartFrame>);
 expect(screen.getByText('Query timed out')).toBeVisible();expect(screen.queryByText('No value')).toBeNull();
 ui.rerender(<ChartFrame theme={theme} title="KPI" empty emptyText="No value"><span>child</span></ChartFrame>);
 expect(screen.getByText('No value')).toBeVisible();
});

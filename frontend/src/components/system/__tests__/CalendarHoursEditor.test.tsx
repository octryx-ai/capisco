import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_k: string, o: any = {}) => String(o.defaultValue ?? _k) }) }));

import { CalendarHoursEditor } from '../CalendarHoursEditor';

describe('Calendar hours', () => {
  it('keeps hours per weekday as spans and drops an emptied day', () => {
    const onChange = vi.fn();
    render(<CalendarHoursEditor value={{ timeZone: 'Asia/Bangkok', workingHours: { MONDAY: ['09:00-17:00'] } }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Tuesday'), { target: { value: '09:00-12:00, 13:00-18:00' } });
    expect(onChange.mock.calls[0][0].workingHours).toEqual({ MONDAY: ['09:00-17:00'], TUESDAY: ['09:00-12:00', '13:00-18:00'] });
    fireEvent.change(screen.getByLabelText('Monday'), { target: { value: '' } });
    expect(onChange.mock.calls[1][0].workingHours).toBeNull();
  });
});

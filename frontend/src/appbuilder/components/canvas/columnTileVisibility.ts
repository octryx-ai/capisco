import { ContainerComponent } from '../../types';
import { BindingContext, resolveBindingString } from '../../utils/binding';
import { isShown } from './ConditionalContainer';
import { getCurrentUserGroups, getCurrentUserRoles, isVisibleForGroups, isVisibleForRoles } from '../../utils/textResolve';

/** properties.visibleWhen: outside the editor a hidden widget takes no tile (and no gap) in the column. */
export const hiddenByBinding = (component: ContainerComponent, editMode: boolean, bindingContext: BindingContext): boolean => {
  const when = component.properties?.visibleWhen;
  return !editMode && typeof when === 'string' && when.trim() !== ''
    && !isShown(when.includes('{{') ? resolveBindingString(when, bindingContext) : when);
};

/** The tile's visibleRoles and visibleGroups admit the current user. */
export const visibleToCurrentUser = (component: ContainerComponent): boolean =>
  isVisibleForRoles(component.properties?.visibleRoles, getCurrentUserRoles())
  && isVisibleForGroups(component.properties?.visibleGroups, getCurrentUserGroups());

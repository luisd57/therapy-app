import { Pipe, PipeTransform } from '@angular/core';
import { formatInstant, InstantStyle } from '../utils/dates';

/** Template access to formatInstant, in the Practice Timezone and Spanish. */
@Pipe({ name: 'appInstant' })
export class InstantPipe implements PipeTransform {
  transform(instant: string, style: InstantStyle): string {
    return formatInstant(instant, style);
  }
}

import { inject } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { filter, Observable, tap } from 'rxjs';
import { Invitation } from '../utils/invitation.model';
import { InvitePatientDialogComponent } from './invite-patient-dialog.component';

/** Gives an opener for the invite dialog that emits only once an invitation is sent. Call it in a field initializer. */
export function injectInvitePatient(): () => Observable<Invitation> {
  const dialog: MatDialog = inject(MatDialog);
  const snackBar: MatSnackBar = inject(MatSnackBar);

  return (): Observable<Invitation> => {
    const ref: MatDialogRef<InvitePatientDialogComponent, Invitation | undefined> = dialog.open(
      InvitePatientDialogComponent,
      { autoFocus: 'first-tabbable' },
    );
    return ref.afterClosed().pipe(
      filter((result: Invitation | undefined): result is Invitation => result !== undefined),
      tap((): void => {
        snackBar.open('Invitación enviada.', 'Cerrar', { duration: 4000 });
      }),
    );
  };
}

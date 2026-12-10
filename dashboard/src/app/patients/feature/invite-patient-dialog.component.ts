import { Component, inject, signal, WritableSignal } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MatDialog,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { filter, Observable } from 'rxjs';
import { extractErrorMessage } from '../../shared/utils/api-response.model';
import { PatientsService } from '../data-access/patients.service';
import { Invitation } from '../utils/invitation.model';

/** Opens the invite dialog and emits the invitation once it is sent. Cancelling emits nothing. */
export function openInviteDialog(dialog: MatDialog): Observable<Invitation> {
  const ref: MatDialogRef<InvitePatientDialogComponent, Invitation | undefined> = dialog.open(
    InvitePatientDialogComponent,
    { autoFocus: 'first-tabbable' },
  );
  return ref
    .afterClosed()
    .pipe(filter((result: Invitation | undefined): result is Invitation => result !== undefined));
}

@Component({
  selector: 'app-invite-patient-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './invite-patient-dialog.component.html',
  styleUrl: './invite-patient-dialog.component.scss',
})
export class InvitePatientDialogComponent {
  private readonly fb: FormBuilder = inject(FormBuilder);
  private readonly patientsService: PatientsService = inject(PatientsService);
  private readonly snackBar: MatSnackBar = inject(MatSnackBar);
  private readonly dialogRef: MatDialogRef<InvitePatientDialogComponent, Invitation | undefined> =
    inject<MatDialogRef<InvitePatientDialogComponent, Invitation | undefined>>(MatDialogRef);

  readonly isLoading: WritableSignal<boolean> = signal(false);
  readonly errorMessage: WritableSignal<string> = signal('');

  readonly inviteForm: FormGroup<{
    email: FormControl<string>;
    patient_name: FormControl<string>;
  }> = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    patient_name: ['', [Validators.required, Validators.maxLength(255)]],
  });

  protected onCancel(): void {
    this.dialogRef.close(undefined);
  }

  protected onSubmit(): void {
    if (this.inviteForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set('');

    this.patientsService.invite(this.inviteForm.getRawValue()).subscribe({
      next: (invitation: Invitation): void => {
        this.isLoading.set(false);
        this.snackBar.open('Invitación enviada.', 'Cerrar', { duration: 4000 });
        this.dialogRef.close(invitation);
      },
      error: (err: unknown): void => {
        this.isLoading.set(false);
        this.errorMessage.set(
          extractErrorMessage(err, 'No se pudo enviar la invitación. Intenta de nuevo.'),
        );
      },
    });
  }
}

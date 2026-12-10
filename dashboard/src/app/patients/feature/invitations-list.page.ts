import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/ui/confirm-dialog/confirm-dialog.component';
import { InstantPipe } from '../../shared/ui/instant.pipe';
import { PatientsService } from '../data-access/patients.service';
import { InvitationStatusChipComponent } from '../ui/invitation-status-chip.component';
import { InvitationsRowActionsComponent } from '../ui/invitations-row-actions.component';
import { Invitation, InvitationStatus } from '../utils/invitation.model';
import { InvitePatientDialogComponent } from './invite-patient-dialog.component';

type FilterValue = InvitationStatus | 'all';

interface FilterOption {
  value: FilterValue;
  label: string;
}

@Component({
  selector: 'app-invitations-list-page',
  imports: [
    InstantPipe,
    MatTableModule,
    MatChipsModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    InvitationStatusChipComponent,
    InvitationsRowActionsComponent,
  ],
  templateUrl: './invitations-list.page.html',
  styleUrl: './invitations-list.page.scss',
})
export class InvitationsListPage implements OnInit {
  private readonly patientsService: PatientsService = inject(PatientsService);
  private readonly dialog: MatDialog = inject(MatDialog);
  private readonly snackBar: MatSnackBar = inject(MatSnackBar);
  private readonly document: Document = inject(DOCUMENT);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);

  readonly isLoading: WritableSignal<boolean> = signal(false);
  readonly errorMessage: WritableSignal<string> = signal('');
  readonly invitations: WritableSignal<Invitation[]> = signal([]);
  readonly selectedFilter: WritableSignal<FilterValue> = signal('all');

  protected readonly filterOptions: readonly FilterOption[] = [
    { value: 'all', label: 'Todas' },
    { value: 'pending', label: 'Pendientes' },
    { value: 'expired', label: 'Expiradas' },
    { value: 'used', label: 'Usadas' },
    { value: 'revoked', label: 'Revocadas' },
  ];

  protected readonly displayedColumns: readonly string[] = [
    'email',
    'patient_name',
    'status',
    'created_at',
    'expires_at',
    'actions',
  ];

  protected readonly filteredInvitations: Signal<Invitation[]> = computed((): Invitation[] => {
    const filter: FilterValue = this.selectedFilter();
    const all: Invitation[] = this.invitations();
    return filter === 'all' ? all : all.filter((inv: Invitation): boolean => inv.status === filter);
  });

  ngOnInit(): void {
    this.fetch();

    // Refresh whenever the tab regains visibility, so a row the therapist watched
    // being used elsewhere shows Used instead of Pending when they come back.
    fromEvent(this.document, 'visibilitychange')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((): void => {
        if (this.document.visibilityState === 'visible') {
          this.fetch();
        }
      });
  }

  protected onFilterChange(value: FilterValue): void {
    this.selectedFilter.set(value);
  }

  protected openInviteDialog(): void {
    const ref: MatDialogRef<InvitePatientDialogComponent, Invitation | undefined> =
      this.dialog.open(InvitePatientDialogComponent, { autoFocus: 'first-tabbable' });
    ref.afterClosed().subscribe((result: Invitation | undefined): void => {
      if (result) {
        this.snackBar.open('Invitación enviada.', 'Cerrar', { duration: 4000 });
        this.fetch();
      }
    });
  }

  protected onResend(invitation: Invitation): void {
    const data: ConfirmDialogData = {
      title: '¿Reenviar la invitación?',
      message:
        'Se enviará un enlace nuevo y el anterior dejará de funcionar. El paciente recibirá un correo nuevo.',
      confirmLabel: 'Reenviar',
    };
    const ref: MatDialogRef<ConfirmDialogComponent, boolean> =
      this.dialog.open(ConfirmDialogComponent, { data });
    ref.afterClosed().subscribe((confirmed: boolean | undefined): void => {
      if (!confirmed) return;
      this.patientsService.resend(invitation.id).subscribe({
        next: (): void => {
          this.snackBar.open('Invitación reenviada.', 'Cerrar', { duration: 4000 });
          this.fetch();
        },
        error: (): void => {
          this.snackBar.open('No se pudo reenviar la invitación.', 'Cerrar', { duration: 4000 });
        },
      });
    });
  }

  protected onRevoke(invitation: Invitation): void {
    const data: ConfirmDialogData = {
      title: '¿Revocar la invitación?',
      message:
        'El paciente no podrá usar el enlace de registro. Esta acción no se puede deshacer.',
      confirmLabel: 'Revocar',
      confirmColor: 'warn',
    };
    const ref: MatDialogRef<ConfirmDialogComponent, boolean> =
      this.dialog.open(ConfirmDialogComponent, { data });
    ref.afterClosed().subscribe((confirmed: boolean | undefined): void => {
      if (!confirmed) return;
      this.patientsService.revoke(invitation.id).subscribe({
        next: (): void => {
          this.snackBar.open('Invitación revocada.', 'Cerrar', { duration: 4000 });
          this.fetch();
        },
        error: (): void => {
          this.snackBar.open('No se pudo revocar la invitación.', 'Cerrar', { duration: 4000 });
        },
      });
    });
  }

  private fetch(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.patientsService.listInvitations().subscribe({
      next: (invitations: Invitation[]): void => {
        this.invitations.set(invitations);
        this.isLoading.set(false);
      },
      error: (): void => {
        this.errorMessage.set('No se pudieron cargar las invitaciones.');
        this.isLoading.set(false);
      },
    });
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../shared/icon';
import { Spinner } from '../../shared/ui/spinner';
import { Modal } from '../../shared/ui/modal';
import { ToastService } from '../../shared/ui/toast';
import { Address, Gender, Prefs, UserProfile } from '../../core/models';
import { UserService } from '../../core/user.service';
import { MOTION_OPTIONS, MotionService } from '../../core/motion.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/api';
import { IMAGE_TYPES, readPhoto } from '../../core/image';
import { Letters } from '../../shared/ui/letters';

/** Champs modifiables du formulaire (comparés au profil enregistré pour détecter les changements) */
interface FormValue {
  username: string;
  email: string;
  phone: string;
  gender: Gender;
  firstName: string;
  lastName: string;
  birthDate: string;
  avatarUrl: string;
  prefs: Prefs;
  addresses: Address[];
}

@Component({
  selector: 'app-settings',
  imports: [Letters, FormsModule, Icon, Spinner, Modal],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Settings {
  private userSvc = inject(UserService);
  private auth = inject(AuthService);
  private toasts = inject(ToastService);
  protected readonly motion = inject(MotionService);
  protected readonly motionOptions = MOTION_OPTIONS;
  protected readonly imageTypes = IMAGE_TYPES;

  /** Le compte de l'accueil n'a ni nom d'utilisateur ni genre : il est identifié par son rôle */
  protected readonly isReceptionist = computed(() => this.auth.role() === 'receptionist');
  protected readonly isMember = computed(() => this.auth.role() === 'member');

  // ----- formulaire (copie locale du profil)
  protected readonly username = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly gender = signal<Gender>('male');
  protected readonly firstName = signal('');
  protected readonly lastName = signal('');
  protected readonly birthDate = signal('');
  protected readonly avatarUrl = signal('');
  protected readonly prefs = signal<Prefs>({
    workoutReminders: true,
    planUpdates: true,
    promotions: false,
    newsletter: false,
  });
  protected readonly addresses = signal<Address[]>([]);

  protected readonly addingAddress = signal(false);
  protected readonly newAddress = signal({
    label: '',
    line1: '',
    city: '',
    zip: '',
    country: 'Tunisia',
  });

  /** Valeurs actuelles du formulaire */
  private readonly value = computed<FormValue>(() => ({
    username: this.username(),
    email: this.email(),
    phone: this.phone(),
    gender: this.gender(),
    firstName: this.firstName(),
    lastName: this.lastName(),
    birthDate: this.birthDate(),
    avatarUrl: this.avatarUrl(),
    prefs: this.prefs(),
    addresses: this.addresses(),
  }));
  /** Vrai dès qu'un champ diffère du profil enregistré : « Save » et « Discard » deviennent actifs */
  protected readonly dirty = computed(
    () => JSON.stringify(this.value()) !== JSON.stringify(this.toForm(this.userSvc.profile())),
  );

  // ----- mot de passe
  protected readonly pwOpen = signal(false);
  protected readonly pwOld = signal('');
  protected readonly pwNew = signal('');
  protected readonly pwMsg = signal<{ text: string; ok: boolean } | null>(null);

  // ----- vérification en deux étapes (code envoyé par e-mail)
  protected readonly twoFactor = computed(() => this.userSvc.profile().twoFactor);
  /** setup : code envoyé, en attente de saisie ; disable : mot de passe demandé */
  protected readonly tfStep = signal<'idle' | 'setup' | 'disable'>('idle');
  protected readonly tfChallenge = signal('');
  protected readonly tfEmail = signal('');
  protected readonly tfCode = signal('');
  protected readonly tfPassword = signal('');
  protected readonly tfBusy = signal(false);
  protected readonly tfMsg = signal<{ text: string; ok: boolean } | null>(null);

  // ----- suppression du compte (adhérent)
  protected readonly deleting = signal(false);
  protected readonly deletePassword = signal('');
  protected readonly deleteConfirm = signal('');
  protected readonly deleteError = signal('');
  protected readonly deleteBusy = signal(false);

  protected readonly saving = signal(false);

  protected readonly prefList: { key: keyof Prefs; label: string }[] = [
    { key: 'workoutReminders', label: 'Workout reminders' },
    { key: 'planUpdates', label: 'Plan updates' },
    { key: 'promotions', label: 'Promotions & offers' },
    { key: 'newsletter', label: 'Newsletter' },
  ];

  constructor() {
    // le formulaire suit le profil enregistré (chargement, enregistrement)
    effect(() => {
      const p = this.userSvc.profile();
      untracked(() => this.fill(p));
    });
  }

  private toForm(p: UserProfile): FormValue {
    return {
      username: p.username,
      email: p.email,
      phone: p.phone,
      gender: p.gender,
      firstName: p.firstName,
      lastName: p.lastName,
      birthDate: p.birthDate,
      avatarUrl: p.avatarUrl,
      prefs: { ...p.prefs },
      addresses: [...p.addresses],
    };
  }
  private fill(p: UserProfile): void {
    const v = this.toForm(p);
    this.username.set(v.username);
    this.email.set(v.email);
    this.phone.set(v.phone);
    this.gender.set(v.gender);
    this.firstName.set(v.firstName);
    this.lastName.set(v.lastName);
    this.birthDate.set(v.birthDate);
    this.avatarUrl.set(v.avatarUrl);
    this.prefs.set(v.prefs);
    this.addresses.set(v.addresses);
  }

  /** Annule les modifications non enregistrées : le formulaire reprend les valeurs du profil */
  protected discard(): void {
    this.fill(this.userSvc.profile());
    this.addingAddress.set(false);
    this.newAddress.set({ label: '', line1: '', city: '', zip: '', country: 'Tunisia' });
    this.toasts.success('Changes discarded.');
  }

  protected togglePref(k: keyof Prefs): void {
    this.prefs.update((p) => ({ ...p, [k]: !p[k] }));
  }

  /** Photo de profil choisie : aperçu immédiat, enregistrée avec « Save changes » */
  protected async onPhoto(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permet de choisir à nouveau la même photo après « Discard »
    if (!file) return;
    try {
      this.avatarUrl.set(await readPhoto(file));
    } catch (err) {
      this.toasts.error((err as Error).message);
    }
  }

  protected setNew(field: 'label' | 'line1' | 'city' | 'zip' | 'country', v: string): void {
    this.newAddress.update((a) => ({ ...a, [field]: v }));
  }
  protected addAddress(): void {
    const a = this.newAddress();
    if (!a.line1.trim() || !a.city.trim()) return;
    this.addresses.update((l) => [
      ...l,
      // pas crypto.randomUUID() : indisponible en HTTP hors localhost (test sur téléphone)
      {
        id: crypto.getRandomValues(new Uint32Array(2)).join('-'),
        ...a,
        label: a.label.trim() || 'Address',
      },
    ]);
    this.newAddress.set({ label: '', line1: '', city: '', zip: '', country: 'Tunisia' });
    this.addingAddress.set(false);
  }
  protected removeAddress(id: string): void {
    this.addresses.update((l) => l.filter((a) => a.id !== id));
  }

  protected async changePassword(): Promise<void> {
    if (this.pwNew().length < 8) {
      this.pwMsg.set({ text: 'The new password must contain at least 8 characters.', ok: false });
      return;
    }
    if (!this.pwOld()) {
      this.pwMsg.set({ text: 'Enter your current password.', ok: false });
      return;
    }
    try {
      await this.auth.changePassword(this.pwOld(), this.pwNew()); // PUT /api/auth/password
      this.pwMsg.set({ text: 'Password updated.', ok: true });
      this.pwOld.set('');
      this.pwNew.set('');
    } catch (err) {
      this.pwMsg.set({ text: errorMessage(err), ok: false });
    }
  }

  // ----- vérification en deux étapes
  /** Interrupteur : activer (envoi d'un code) ou désactiver (mot de passe) */
  protected async toggleTwoFactor(): Promise<void> {
    this.tfMsg.set(null);
    if (this.tfStep() !== 'idle') {
      this.cancelTwoFactor();
      return;
    }
    if (this.twoFactor()) {
      this.tfPassword.set('');
      this.tfStep.set('disable');
      return;
    }
    await this.sendSetupCode();
  }
  protected async sendSetupCode(): Promise<void> {
    this.tfBusy.set(true);
    try {
      const res = await this.auth.setupTwoFactor(); // POST /api/auth/2fa/setup
      this.tfChallenge.set(res.challenge);
      this.tfEmail.set(res.email);
      this.tfCode.set('');
      this.tfStep.set('setup');
    } catch (err) {
      this.tfMsg.set({ text: errorMessage(err), ok: false });
    } finally {
      this.tfBusy.set(false);
    }
  }
  protected async confirmTwoFactor(): Promise<void> {
    if (!/^\d{6}$/.test(this.tfCode().trim())) {
      this.tfMsg.set({ text: 'Enter the 6-digit code from the email.', ok: false });
      return;
    }
    this.tfBusy.set(true);
    try {
      await this.userSvc.apply(
        await this.auth.enableTwoFactor(this.tfChallenge(), this.tfCode().trim()),
      );
      this.tfStep.set('idle');
      this.tfMsg.set({ text: 'Two-factor authentication is on.', ok: true });
    } catch (err) {
      this.tfMsg.set({ text: errorMessage(err), ok: false });
    } finally {
      this.tfBusy.set(false);
    }
  }
  protected async disableTwoFactor(): Promise<void> {
    this.tfBusy.set(true);
    try {
      await this.userSvc.apply(await this.auth.disableTwoFactor(this.tfPassword()));
      this.tfStep.set('idle');
      this.tfMsg.set({ text: 'Two-factor authentication is off.', ok: true });
    } catch (err) {
      this.tfMsg.set({ text: errorMessage(err), ok: false });
    } finally {
      this.tfBusy.set(false);
    }
  }
  protected cancelTwoFactor(): void {
    this.tfStep.set('idle');
    this.tfCode.set('');
    this.tfPassword.set('');
    this.tfMsg.set(null);
  }

  protected async logoutEverywhere(): Promise<void> {
    try {
      await this.auth.logoutEverywhere(); // POST /api/auth/logout-all
    } catch (err) {
      this.toasts.error(errorMessage(err));
    }
  }

  // ----- suppression du compte
  protected openDelete(): void {
    this.deletePassword.set('');
    this.deleteConfirm.set('');
    this.deleteError.set('');
    this.deleting.set(true);
  }
  protected async deleteAccount(): Promise<void> {
    if (this.deleteConfirm().trim().toUpperCase() !== 'DELETE') {
      this.deleteError.set('Type DELETE to confirm.');
      return;
    }
    if (!this.deletePassword()) {
      this.deleteError.set('Enter your password.');
      return;
    }
    this.deleteBusy.set(true);
    this.deleteError.set('');
    try {
      await this.auth.deleteAccount(this.deletePassword()); // DELETE /api/profile
    } catch (err) {
      this.deleteError.set(errorMessage(err));
    } finally {
      this.deleteBusy.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      const v = this.value();
      await this.userSvc.update({
        // PUT /api/profile (l'accueil n'a ni nom d'utilisateur ni genre)
        ...(this.isReceptionist()
          ? {}
          : { username: v.username.trim() || 'Member', gender: v.gender }),
        email: v.email.trim(),
        phone: v.phone,
        firstName: v.firstName,
        lastName: v.lastName,
        birthDate: v.birthDate,
        avatarUrl: v.avatarUrl,
        prefs: v.prefs,
        addresses: v.addresses,
      });
      this.toasts.success('Settings saved.');
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}

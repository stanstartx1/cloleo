import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Camera, ChevronRight, ClipboardList, LayoutDashboard, Loader2, MapPin, MessageCircle, Pencil, Store, UserRound, Mail, Heart, Wallet } from 'lucide-react';
import { toAbsoluteMediaUrl } from '../utils/media';
import './AccountOverview.css';

const roles = {
  customer: { label: 'Acheteur' },
  vendor: { label: 'Vendeur', dashboard: '/vendeur' },
  dropshipper: { label: 'Revendeur', dashboard: '/revendeur' },
  revendeur: { label: 'Revendeur', dashboard: '/revendeur' },
  enterprise: { label: 'Entreprise', dashboard: '/enterprise' },
  driver: { label: 'Livreur', dashboard: '/livreur/home' },
  admin: { label: 'Administrateur', dashboard: '/admin' },
  super_admin: { label: 'Administrateur', dashboard: '/admin' }
};

export default function AccountOverview({ user, onBack, onPhoto, onEdit, uploading }) {
  const [failedPhoto, setFailedPhoto] = useState(null);
  const role = roles[user?.role] || { label: 'Membre' };
  const joined = user?.created_at && !Number.isNaN(Date.parse(user.created_at))
    ? new Date(user.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null;
  const initials = (user?.name || 'U').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const shortcuts = [
    ...(role.dashboard ? [{ to: role.dashboard, label: 'Tableau de bord', icon: LayoutDashboard }] : [{ to: '/favoris', label: 'Mes favoris', icon: Heart }]),
    { to: '/commandes', label: 'Mes commandes', icon: ClipboardList },
    { to: '/wallet', label: 'Mon portefeuille', icon: Wallet },
    { to: '/mes-messages', label: 'Messagerie', icon: MessageCircle }
  ];
  return <section className="account-overview" aria-label="Mon compte">
    <div className="account-cover">
      {user?.cover_photo && <img className="account-cover-photo" src={toAbsoluteMediaUrl(user.cover_photo)} alt="" />}
      <div className="account-cover-toolbar">
        <span className="account-cover-title"><UserRound size={16} /> Mon compte</span>
        <button type="button" onClick={onBack} className="account-back"><ArrowLeft size={16} /> <span>Retour</span></button>
      </div>
    </div>
    <div className="account-identity">
      <div className="account-avatar-ring">
        <div className="account-avatar">{user?.profile_photo && failedPhoto !== user.profile_photo
          ? <img src={toAbsoluteMediaUrl(user.profile_photo)} alt={user?.name || 'Photo de profil'} onError={() => setFailedPhoto(user.profile_photo)} />
          : <span>{initials}</span>}</div>
      </div>
      <span className="account-role">{role.label}</span>
      <h1>{user?.name || 'Mon profil'}</h1>
      {user?.shop_name && <p className="account-shop-name"><Store size={15} /> {user.shop_name}</p>}
      <div className="account-meta">
        {user?.is_verified && <span className="account-verified"><BadgeCheck size={15} /> Profil vérifié</span>}
        {user?.email && <span><Mail size={14} /> {user.email}</span>}
        {joined && <span>Membre depuis {joined}</span>}
        {(user?.city || user?.location) && <span><MapPin size={14} /> {user.city || user.location}</span>}
      </div>
      <div className="account-actions">
        <button type="button" className="account-primary" onClick={onEdit}><Pencil size={17} /> Modifier mon profil</button>
        <button type="button" className="account-secondary" onClick={onPhoto} disabled={uploading}>
          {uploading ? <Loader2 size={17} className="animate-spin" /> : <Camera size={17} />} Changer la photo
        </button>
      </div>
    </div>
    <nav className="account-shortcuts" aria-label="Raccourcis du compte">
      {shortcuts.map(({ to, label, icon: Icon }) => <Link to={to} key={to}>
        <span className="account-shortcut-icon"><Icon size={19} /></span>
        <span>{label}</span><ChevronRight size={16} className="account-chevron" />
      </Link>)}
    </nav>
  </section>;
}

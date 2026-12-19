import AccountOverview from '../components/AccountOverview';
import { publishProfilePhoto } from '../utils/profilePhotos';
﻿import { API_URL, API_BASE, WS_URL } from '../config/api';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { 
  User, Mail, Phone, Lock, Camera, Save, Eye, EyeOff, 
  Shield, Bell, MapPin, Store, Loader2, CheckCircle,
  ArrowLeft, Edit2, Upload
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { toast } from 'sonner';
import { toAbsoluteMediaUrl } from '../utils/media';

const API = API_URL;

const ProfileSettingsPage = () => {
  const navigate = useNavigate();
  const { preference, setTheme } = useTheme();
  const { user, token, updateUser } = useAuth();
  const fileInputRef = useRef(null);
  const settingsRef = useRef(null);
  const [activeTab, setActiveTab] = useState('profile');

  const [loading, setLoading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [profileData, setProfileData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    shop_name: user?.shop_name || '',
    shop_description: user?.shop_description || '',
    location: user?.location || '',
    city: user?.city || '',
    shop_location_coordinates: user?.shop_location_coordinates || null,
    payout_network: user?.payout_network || '',
    payout_phone: user?.payout_phone || ''
  });

  const [passwordData, setPasswordData] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });

  const [notifications, setNotifications] = useState({});
  const [notificationStatus, setNotificationStatus] = useState('loading');
  const loadNotifications = useCallback(async () => {
    if (!token) return;
    setNotificationStatus('loading');
    try {
      const { data } = await axios.get(`${API}/notifications/preferences`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications({
        web_push: data.web_push ?? true,
        sms_urgent: data.sms_urgent ?? true,
        email_digest: data.email_digest ?? true,
        order_updates: data.order_updates ?? true,
        chat_messages: data.chat_messages ?? true
      });
      setNotificationStatus('ready');
    } catch {
      setNotificationStatus('error');
    }
  }, [token]);

  useEffect(() => { loadNotifications(); }, [loadNotifications]);

  const saveNotifications = async () => {
    setNotificationStatus('saving');
    try {
      await axios.put(`${API}/notifications/preferences`, notifications, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotificationStatus('ready');
      toast.success('Préférences enregistrées');
    } catch {
      setNotificationStatus('ready');
      toast.error('Impossible d’enregistrer les préférences');
    }
  };

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await axios.put(`${API}/users/profile`, profileData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (updateUser) {
        updateUser(response.data);
      }
      toast.success('Profil mis à jour avec succès !');
    } catch (error) {
      console.error('Profile update error:', error);
      toast.error(error.response?.data?.detail || 'Erreur lors de la mise à jour');
    } finally {
      setLoading(false);
    }
  };

  const captureShopLocation = () => {
    if (!navigator.geolocation) {
      toast.error('La géolocalisation n’est pas disponible sur cet appareil');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setProfileData((previous) => ({
          ...previous,
          shop_location_coordinates: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
          },
        }));
        toast.success('Position GPS de la boutique ajoutée. Enregistrez le profil pour la partager avec les livreurs.');
      },
      () => toast.error('Position non récupérée. Autorisez la géolocalisation puis réessayez.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();

    if (passwordData.new_password !== passwordData.confirm_password) {
      toast.error('Les mots de passe ne correspondent pas');
      return;
    }

    if (passwordData.new_password.length < 6) {
      toast.error('Le mot de passe doit contenir au moins 6 caractères');
      return;
    }

    setLoading(true);

    try {
      await axios.put(`${API}/users/password`, {
        current_password: passwordData.current_password,
        new_password: passwordData.new_password
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setPasswordData({ current_password: '', new_password: '', confirm_password: '' });
      toast.success('Mot de passe modifié avec succès !');
    } catch (error) {
      console.error('Password change error:', error);
      toast.error(error.response?.data?.detail || 'Erreur lors du changement de mot de passe');
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Veuillez sélectionner une image');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('L\'image ne doit pas dépasser 5 Mo');
      return;
    }

    setUploadingPhoto(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await axios.post(`${API}/users/profile/photo`, formData, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      
      publishProfilePhoto(user?.id, response.data.url);
      if (updateUser) {
        updateUser({ profile_photo: response.data.url });
      }
      toast.success('Photo de profil mise à jour !');
    } catch (error) {
      console.error('Photo upload error:', error);
      toast.error(error.response?.data?.detail || 'Erreur lors du téléchargement');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const editProfile = () => {
    setActiveTab('profile');
    settingsRef.current?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  };

  return (
    <div className="account-settings">
      <div className="account-settings-inner">
        <AccountOverview user={user} uploading={uploadingPhoto}
          onBack={() => window.history.length > 1 ? navigate(-1) : navigate('/')}
          onPhoto={() => fileInputRef.current?.click()} onEdit={editProfile} />
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
        <div ref={settingsRef} className="account-content">
        {/* Settings Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="account-tabs">
            <TabsTrigger value="profile" className="account-tab">
              <User className="w-4 h-4 mr-2" />
              Profil
            </TabsTrigger>
            <TabsTrigger value="security" className="account-tab">
              <Lock className="w-4 h-4 mr-2" />
              Sécurité
            </TabsTrigger>
            <TabsTrigger value="notifications" className="account-tab">
              <Bell className="w-4 h-4 mr-2" />
              Notifications
            </TabsTrigger>
          </TabsList>

          {/* Profile Tab */}
          <TabsContent value="profile">
            <Card className="mb-4">
              <CardHeader>
                <CardTitle>Apparence</CardTitle>
                <CardDescription>Choisissez le thème de Cloléo sur cet appareil.</CardDescription>
              </CardHeader>
              <CardContent>
                <label htmlFor="theme-preference" className="block text-sm font-medium mb-2">Thème</label>
                <select id="theme-preference" value={preference} onChange={event => setTheme(event.target.value)}
                  className="rounded-md border bg-background text-foreground px-3 py-2">
                  <option value="system">Automatique selon l’appareil</option>
                  <option value="light">Clair</option>
                  <option value="dark">Sombre</option>
                </select>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Informations personnelles</CardTitle>
                <CardDescription>Mettez à jour vos informations de profil</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleProfileUpdate} className="space-y-6">
                  <div className="grid md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
                        <User className="w-4 h-4 text-gray-400" />
                        Nom complet
                      </label>
                      <Input
                        value={profileData.name}
                        onChange={(e) => setProfileData(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Votre nom"
                        className="h-12"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
                        <Mail className="w-4 h-4 text-gray-400" />
                        Email
                      </label>
                      <Input
                        type="email"
                        value={profileData.email}
                        onChange={(e) => setProfileData(prev => ({ ...prev, email: e.target.value }))}
                        placeholder="votre@email.com"
                        className="h-12"
                        disabled
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
                        <Phone className="w-4 h-4 text-gray-400" />
                        Téléphone
                      </label>
                      <Input
                        value={profileData.phone}
                        onChange={(e) => setProfileData(prev => ({ ...prev, phone: e.target.value }))}
                        placeholder="+225 07 00 00 00"
                        className="h-12"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-gray-400" />
                        Ville
                      </label>
                      <Input
                        value={profileData.city}
                        onChange={(e) => setProfileData(prev => ({ ...prev, city: e.target.value }))}
                        placeholder="Abidjan"
                        className="h-12"
                      />
                    </div>
                  </div>

                  {['vendor', 'dropshipper', 'revendeur', 'enterprise', 'driver'].includes(user?.role) && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-4">
                      <div>
                        <h3 className="font-semibold text-slate-900">Compte Mobile Money pour les versements</h3>
                        <p className="text-sm text-slate-600 mt-1">Les gains sont retenus jusqu’à la livraison validée par PIN, puis versés automatiquement. Choisissez le réseau exact du numéro.</p>
                      </div>
                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-gray-700">Réseau</label>
                          <select
                            value={profileData.payout_network}
                            onChange={(e) => setProfileData(prev => ({ ...prev, payout_network: e.target.value }))}
                            className="h-12 w-full rounded-md border border-input bg-background px-3 text-sm"
                          >
                            <option value="">Sélectionner le réseau</option>
                            <option value="orange_ci">Orange Money</option>
                            <option value="mtn_ci">MTN MoMo</option>
                            <option value="moov_ci">Moov Money</option>
                            <option value="wave_ci">Wave</option>
                          </select>
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-gray-700">Numéro de réception</label>
                          <Input
                            value={profileData.payout_phone}
                            onChange={(e) => setProfileData(prev => ({ ...prev, payout_phone: e.target.value }))}
                            placeholder="+225 07 00 00 00 00"
                            className="h-12"
                          />
                        </div>
                      </div>
                      <p className="text-xs text-slate-500">Vérifiez attentivement le numéro et le réseau. Les frais de transfert SasPay sont ajoutés au débit marchand afin que le montant affiché vous soit versé.</p>
                    </div>
                  )}

                  {/* Vendor/Dropshipper specific fields */}
                  {['vendor', 'dropshipper', 'revendeur', 'enterprise'].includes(user?.role) && (
                    <div className="border-t pt-6 space-y-4">
                      <h3 className="font-semibold flex items-center gap-2">
                        <Store className="w-5 h-5 text-orange-500" />
                        Informations boutique
                      </h3>
                      
                      <div className="grid md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-gray-700">
                            Nom de la boutique
                          </label>
                          <Input
                            value={profileData.shop_name}
                            onChange={(e) => setProfileData(prev => ({ ...prev, shop_name: e.target.value }))}
                            placeholder="Ma Boutique"
                            className="h-12"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm font-medium text-gray-700">
                            Localisation
                          </label>
                          <Input
                            value={profileData.location}
                            onChange={(e) => setProfileData(prev => ({ ...prev, location: e.target.value, shop_location_coordinates: null }))}
                            placeholder="Cocody, Abidjan"
                            className="h-12"
                          />
                        </div>
                      </div>

                      <div className="rounded-xl border border-orange-100 bg-orange-50 p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="font-medium text-slate-900">Point de retrait GPS</p>
                            <p className="text-sm text-slate-600">
                              {profileData.shop_location_coordinates
                                ? `Position enregistrée (précision ±${Math.round(profileData.shop_location_coordinates.accuracy || 0)} m)`
                                : 'Depuis votre boutique, ajoutez sa position exacte pour guider le livreur avant la récupération du colis.'}
                            </p>
                          </div>
                          <Button type="button" variant="outline" onClick={captureShopLocation} className="shrink-0">
                            <MapPin className="mr-2 h-4 w-4" />
                            Définir le point de retrait
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-medium text-gray-700">
                          Description de la boutique
                        </label>
                        <textarea
                          value={profileData.shop_description}
                          onChange={(e) => setProfileData(prev => ({ ...prev, shop_description: e.target.value }))}
                          placeholder="Décrivez votre boutique..."
                          className="w-full p-3 border rounded-xl h-24 resize-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <Button 
                      type="submit" 
                      disabled={loading}
                      className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4 mr-2" />
                      )}
                      Enregistrer les modifications
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Security Tab */}
          <TabsContent value="security">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-orange-500" />
                  Sécurité du compte
                </CardTitle>
                <CardDescription>Gérez votre mot de passe et la sécurité de votre compte</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePasswordChange} className="space-y-6 max-w-md">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">
                      Mot de passe actuel
                    </label>
                    <div className="relative">
                      <Input
                        type={showCurrentPassword ? 'text' : 'password'}
                        value={passwordData.current_password}
                        onChange={(e) => setPasswordData(prev => ({ ...prev, current_password: e.target.value }))}
                        placeholder="••••••••"
                        className="h-12 pr-12"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showCurrentPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">
                      Nouveau mot de passe
                    </label>
                    <div className="relative">
                      <Input
                        type={showNewPassword ? 'text' : 'password'}
                        value={passwordData.new_password}
                        onChange={(e) => setPasswordData(prev => ({ ...prev, new_password: e.target.value }))}
                        placeholder="••••••••"
                        className="h-12 pr-12"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                    <p className="text-xs text-gray-500">Minimum 6 caractères</p>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">
                      Confirmer le nouveau mot de passe
                    </label>
                    <Input
                      type="password"
                      value={passwordData.confirm_password}
                      onChange={(e) => setPasswordData(prev => ({ ...prev, confirm_password: e.target.value }))}
                      placeholder="••••••••"
                      className="h-12"
                    />
                  </div>

                  <Button 
                    type="submit" 
                    disabled={loading || !passwordData.current_password || !passwordData.new_password}
                    className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Lock className="w-4 h-4 mr-2" />
                    )}
                    Modifier le mot de passe
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Notifications Tab */}
          <TabsContent value="notifications">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-orange-500" />
                  Préférences de notification
                </CardTitle>
                <CardDescription>Choisissez comment vous souhaitez être notifié</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Email Notifications */}
                <div className="space-y-4">
                  <h4 className="font-medium text-gray-700">Canaux et événements</h4>
                  
                  <div className="space-y-3">
                    {[
                      { key: 'order_updates', label: 'Commandes', desc: 'Suivi et changements de statut des commandes' },
                      { key: 'chat_messages', label: 'Messagerie', desc: 'Nouveaux messages dans vos conversations' },
                      { key: 'web_push', label: 'Notifications web', desc: 'Alertes sur les appareils abonnés' },
                      { key: 'sms_urgent', label: 'SMS urgents', desc: 'Alertes urgentes par SMS' },
                      { key: 'email_digest', label: 'Récapitulatif par email', desc: 'Résumé de votre activité par email' }
                    ].map(item => (
                      <label key={item.key} className="flex items-center justify-between p-4 bg-gray-50 rounded-xl cursor-pointer hover:bg-gray-100 transition-colors">
                        <div>
                          <p className="font-medium text-gray-700">{item.label}</p>
                          <p className="text-sm text-gray-500">{item.desc}</p>
                        </div>
                        <div className="relative">
                          <input
                            type="checkbox"
                            disabled={notificationStatus !== 'ready'}
                            checked={Boolean(notifications[item.key])}
                            onChange={(e) => setNotifications(prev => ({ ...prev, [item.key]: e.target.checked }))}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-500"></div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {notificationStatus === 'error' ? (
                  <Button type="button" onClick={loadNotifications}>Réessayer le chargement</Button>
                ) : (
                  <Button type="button" onClick={saveNotifications} disabled={notificationStatus !== 'ready'}
                    className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600">
                    {notificationStatus === 'saving' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    Enregistrer les préférences
                  </Button>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        </div>
      </div>
    </div>
  );
};

export default ProfileSettingsPage;

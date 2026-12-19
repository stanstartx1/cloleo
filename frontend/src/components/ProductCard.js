import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, MessageCircle, Star, MapPin, Eye, Store, BadgeCheck, Share2, Copy, Check, ShoppingCart, Zap, Tag } from 'lucide-react';
import { useFavorites } from '../context/FavoritesContext';
import { useAuth } from '../context/AuthContext';
import { useChat } from './FloatingChat';
import { useCart } from '../context/CartContext';
import { Button } from './ui/button';
import { toast } from 'sonner';
import { cn } from '../lib/utils';
import { copyToClipboard, shareOrCopy } from '../utils/share';
import { getCountryByCode, getCountryFlagUrl } from '../utils/countries';
import UserAvatar from './UserAvatar';
import { useLanguage } from '../context/LanguageContext';

const formatPrice = (price, currency = 'FCFA') => {
  if (currency === 'FCFA') {
    return new Intl.NumberFormat('fr-FR').format(price) + ' FCFA';
  }
  return '$' + price.toFixed(2);
};

const ProductCard = ({ product, className, showContactButton = true, showSellerInfo = true }) => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { startConversation } = useChat();
  const { addToCart } = useCart();
  const { t } = useLanguage();
  const favorite = isFavorite(product.id);
  const [isHovered, setIsHovered] = useState(false);
  const [copied, setCopied] = useState(false);

  const hasPromo = product.promo_price_fcfa && product.promo_price_fcfa < product.price_fcfa;
  const displayPrice = hasPromo ? product.promo_price_fcfa : product.price_fcfa;
  const originCountry = getCountryByCode(product.origin_country_code) || null;
  const originName = product.origin_country_name || originCountry?.name || null;
  const originFlagUrl = getCountryFlagUrl(product.origin_country_code);

  const productUrl = product.seller_role === 'enterprise' 
    ? `${window.location.origin}/entreprise/produit/${product.id}`
    : `${window.location.origin}/produit/${product.id}`;

  const handleShare = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const res = await shareOrCopy({
        title: product.name,
        text: `Découvrez ${product.name} sur Cloléo - ${formatPrice(displayPrice)}`,
        url: productUrl
      });
      if (res.copied) {
        setCopied(true);
        toast.success('Lien copié !');
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      handleCopyLink(e);
    }
  };

  const handleCopyLink = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const ok = await copyToClipboard(productUrl);
      if (!ok) throw new Error('copy_failed');
      setCopied(true);
      toast.success('Lien copié !');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleContactVendor = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      toast.error('Veuillez vous connecter pour contacter le vendeur');
      navigate('/connexion');
      return;
    }
    try {
      const conversation = await startConversation(product.id, null, {
        seller_id: product.seller_id,
        seller_name: product.seller_name || product.seller?.shop_name || product.seller?.name,
        product_name: product.name,
        product_image: product.images?.[0]
      });
      if (!conversation?.conversationId) {
        toast.error("Impossible d'ouvrir la conversation");
        return;
      }
      toast.success('Conversation ouverte !');
    } catch (error) {
      console.error('Error starting conversation:', error);
      toast.error('Erreur lors de l\'ouverture du chat');
    }
  };

  const handleToggleFavorite = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const success = await toggleFavorite(product.id);
    if (success) {
      toast.success(favorite ? 'Retiré des favoris' : 'Ajouté aux favoris');
    }
  };

  const handleVisitShop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (product.seller_id && product.seller_id !== 'system') {
      navigate(`/vendeur-boutique/${product.seller_id}`);
    }
  };

  const handleAddToCart = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const success = await addToCart(product.id);
    if (success) {
      toast.success(t('commerce.productAdded'));
    } else {
      toast.error('Erreur lors de l\'ajout au panier');
    }
  };

  const handleBuyNow = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const success = await addToCart(product.id);
    if (success) {
      toast.success('Redirection vers le paiement...');
      navigate('/checkout');
    } else {
      toast.error('Erreur lors de l\'achat');
    }
  };

  const isRealVendor = product.seller_id && product.seller_id !== 'system';

  return (
    <Link 
      to={product.seller_role === 'enterprise' ? `/entreprise/produit/${product.id}` : `/produit/${product.id}`}
      className={cn(
        "product-card group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm",
        "transition-all duration-500 ease-out transform-gpu",
        "hover:-translate-y-3 hover:shadow-2xl hover:shadow-primary/20 hover:border-primary/40",
        "relative",
        className
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      data-testid={`product-card-${product.id}`}
    >
      {/* Glow effect on hover */}
      <div className={cn(
        "absolute -inset-0.5 bg-gradient-to-r from-orange-500 to-amber-500 rounded-2xl opacity-0 blur transition-opacity duration-500 -z-10",
        isHovered && "opacity-30"
      )} />

      {/* Product metadata stays outside the image so it never hides the item. */}
      {(originName || hasPromo || product.wholesale_enabled || product.condition === 'neuf' || product.is_featured) && (
      <div className="product-card-meta flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-white px-2 py-1.5">
        {(originCountry || originName) && (
          <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
            {originFlagUrl ? (
              <img src={originFlagUrl} alt="" className="h-3 w-4 rounded-sm object-cover" />
            ) : (
              <span>🌍</span>
            )}
            <span className="max-w-[96px] truncate">
              {product.made_in_enabled ? `Made in ${originName}` : originName}
            </span>
          </span>
        )}
        {hasPromo && (
          <span className="flex items-center gap-1 rounded-full bg-gradient-to-r from-red-500 to-rose-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            <Tag className="h-3 w-3" />
            Promo -{Math.round((1 - product.promo_price_fcfa / product.price_fcfa) * 100)}%
          </span>
        )}
        {product.wholesale_enabled && (
          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            En gros dès {product.wholesale_min_quantity}
          </span>
        )}
        {product.condition === 'neuf' && (
          <span className="rounded-full bg-gradient-to-r from-emerald-500 to-green-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            Neuf
          </span>
        )}
        {product.is_featured && !hasPromo && (
          <span className="rounded-full bg-gradient-to-r from-purple-500 to-pink-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            ⭐ Vedette
          </span>
        )}
      </div>
      )}
      
      {/* Image Container */}
      <div className="product-card-image relative h-36 flex-shrink-0 overflow-hidden border-b border-slate-100 bg-white md:h-40 lg:h-44">
        <img
          src={product.images?.[0] || 'https://via.placeholder.com/400'}
          alt={product.name}
          className={cn(
            "w-full h-full object-contain object-center p-2 transition-all duration-700 ease-out",
            "md:group-hover:scale-105 md:group-hover:brightness-105",
            isHovered && "scale-105 brightness-105"
          )}
          loading="lazy"
          decoding="async"
          sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 25vw"
        />
        
        {/* Animated gradient overlay */}
        <div className={cn(
          "absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent transition-all duration-500",
          isHovered ? "opacity-100" : "opacity-0"
        )} />
        
        {/* Shine effect */}
        <div className={cn(
          "absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full transition-transform duration-1000",
          isHovered && "translate-x-full"
        )} />
        
        {/* Badges */}
        <div className="hidden">
          {(originCountry || originName) && (
            <span className="bg-white/95 text-slate-800 text-[10px] font-semibold px-2 py-0.5 rounded-full shadow flex items-center gap-1">
              {originFlagUrl ? (
                <img src={originFlagUrl} alt="" className="w-4 h-3 rounded-sm object-cover" />
              ) : (
                <span>🌍</span>
              )}
              <span className="truncate max-w-[110px]">
                {product.made_in_enabled ? `Made in ${originName}` : originName}
              </span>
            </span>
          )}
          {/* Badge EN PROMO — toujours visible */}
          {hasPromo && (
            <span className={cn(
              "bg-gradient-to-r from-red-500 to-rose-500 text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1",
              "transform transition-all duration-500",
              isHovered && "scale-110 -rotate-3 shadow-red-500/50"
            )}>
              <Tag className="w-3 h-3" />
              En Promo -{Math.round((1 - product.promo_price_fcfa / product.price_fcfa) * 100)}%
            </span>
          )}
          {product.condition === 'neuf' && (
            <span className={cn(
              "bg-gradient-to-r from-emerald-500 to-green-500 text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-lg",
              "transform transition-all duration-500 delay-75",
              isHovered && "scale-110 rotate-3 shadow-emerald-500/50"
            )}>
              Neuf
            </span>
          )}
          {product.is_featured && !hasPromo && (
            <span className={cn(
              "bg-gradient-to-r from-purple-500 to-pink-500 text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-lg",
              "transform transition-all duration-500 delay-100",
              isHovered ? "scale-110 animate-none" : "animate-pulse"
            )}>
              ⭐ Vedette
            </span>
          )}
        </div>

        {/* Favorite button */}
        <button
          onClick={handleToggleFavorite}
          className={cn(
            "absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center z-10",
            "transition-all duration-300 transform backdrop-blur-sm",
            "hover:scale-110 active:scale-95",
            favorite 
              ? "bg-red-500 text-white shadow-lg shadow-red-500/40" 
              : "bg-white/80 text-gray-600 hover:bg-white hover:text-red-500 hover:shadow-lg"
          )}
          data-testid={`favorite-btn-${product.id}`}
        >
          <Heart className={cn(
            "w-5 h-5 transition-all duration-300",
            favorite && "fill-current scale-110"
          )} />
        </button>

        {/* Share buttons - appear on hover */}
        <div className={cn(
          "absolute top-3 right-14 flex gap-1.5 transform transition-all duration-300 z-10",
          isHovered ? "translate-x-0 opacity-100" : "translate-x-4 opacity-0"
        )}>
          <button
            onClick={handleShare}
            className="w-8 h-8 rounded-full bg-white/80 backdrop-blur-sm text-gray-600 flex items-center justify-center hover:bg-white hover:text-orange-500 hover:shadow-lg transition-all duration-200 hover:scale-110"
            title="Partager"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleCopyLink}
            className={cn(
              "w-8 h-8 rounded-full backdrop-blur-sm flex items-center justify-center transition-all duration-200 hover:scale-110",
              copied 
                ? "bg-green-500 text-white" 
                : "bg-white/80 text-gray-600 hover:bg-white hover:text-orange-500 hover:shadow-lg"
            )}
            title="Copier le lien"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>

        {/* Contact Vendor Button - Slide up animation */}
        {showContactButton && (
          <div className={cn(
            "absolute bottom-0 left-0 right-0 p-4 transform transition-all duration-500 ease-out hidden md:block",
            isHovered ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
          )}>
            <Button
              onClick={handleContactVendor}
              className={cn(
                "w-full backdrop-blur-sm text-white font-bold",
                "bg-gradient-to-r from-fuchsia-600 via-orange-500 to-amber-500",
                "hover:from-fuchsia-700 hover:via-orange-600 hover:to-amber-600",
                "transition-all duration-300 shadow-xl shadow-orange-500/30 rounded-xl py-5",
                "border border-white/20"
              )}
              size="lg"
              data-testid={`contact-vendor-btn-${product.id}`}
            >
              <MessageCircle className="w-5 h-5 mr-2" />
              {t('commerce.contactSeller')}
            </Button>
          </div>
        )}

        {/* Quick view icon */}
        <div className={cn(
          "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 transition-all duration-500",
          isHovered ? "opacity-100 scale-100" : "opacity-0 scale-75"
        )}>
          <div className="w-14 h-14 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center shadow-xl">
            <Eye className="w-6 h-6 text-gray-700" />
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="product-card-content p-2 relative flex-1 min-h-0">
        <div className={cn(
          "absolute inset-0 bg-gradient-to-t from-orange-50/50 to-transparent transition-opacity duration-500",
          isHovered ? "opacity-100" : "opacity-0"
        )} />
        
        <div className="product-card-body relative h-full flex flex-col min-h-0">
          <h3 className={cn(
            "product-card-title font-semibold text-[13px] line-clamp-2 min-h-[2rem] mb-1 transition-all duration-300",
            isHovered && "text-primary"
          )}>
            {product.name}
          </h3>

          <div className={cn(
            "flex items-center gap-1.5 mb-1 transition-all duration-300",
            isHovered && "scale-105 origin-left"
          )}>
            <div className="flex items-center gap-1 bg-amber-50 px-1.5 py-0.5 rounded-full">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              <span className="text-xs font-semibold text-amber-700">{product.rating || '4.5'}</span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              ({product.reviews_count || 0} avis)
            </span>
            <span className="text-[11px] text-muted-foreground">
              • {product.sales_count || 0} vendus
            </span>
          </div>

          {/* Seller Info */}
          {showSellerInfo && (product.seller_name || product.city) && (
            <div className={cn(
              "product-card-seller mb-1 p-1.5 rounded-lg min-h-[2rem] transition-all duration-300",
              isHovered ? "bg-orange-50/80" : "bg-gray-50/80"
            )}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {isRealVendor ? (
                    <UserAvatar
                      photo={product.seller_profile_photo || product.seller?.profile_photo}
                      name={product.seller_name || product.seller?.name}
                      size="w-7 h-7"
                      textSize="text-xs"
                      className="flex-shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center flex-shrink-0">
                      <Store className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <p className="text-[11px] font-medium text-gray-900 truncate">
                        {product.seller_name || 'Boutique Cloléo'}
                      </p>
                      {isRealVendor && (
                        <BadgeCheck className="w-3.5 h-3.5 text-orange-500 flex-shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      <MapPin className="w-2.5 h-2.5" />
                      <span className="truncate">{product.city || 'Abidjan'}</span>
                    </div>
                  </div>
                </div>
                {isRealVendor && (
                  <button
                    onClick={handleVisitShop}
                    className={cn(
                      "text-[10px] font-medium px-2 py-1 rounded-full flex-shrink-0 transition-all duration-300",
                      "bg-gradient-to-r from-orange-500/10 to-amber-500/10 text-orange-600",
                      "hover:from-orange-500 hover:to-amber-500 hover:text-white hover:shadow-md"
                    )}
                    data-testid={`visit-shop-btn-${product.id}`}
                  >
                    <span className="flex items-center gap-1">
                      <Store className="w-3 h-3" />
                      Boutique
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {!showSellerInfo && (product.city || product.location) && (
            <div className={cn(
              "flex items-center gap-1 text-xs text-muted-foreground mb-3 transition-all duration-300",
              isHovered && "text-primary/60"
            )}>
              <MapPin className="w-3 h-3" />
              {product.city || 'Abidjan'}
            </div>
          )}

          {/* Prix */}
          <div className={cn(
            "flex items-end gap-2 transition-all duration-300",
            isHovered && "scale-105 origin-left"
          )}>
            <span className={cn(
              "text-lg font-bold bg-clip-text text-transparent",
              hasPromo 
                ? "bg-gradient-to-r from-red-600 to-rose-600"
                : "bg-gradient-to-r from-orange-600 to-amber-600"
            )}>
              {formatPrice(displayPrice)}
            </span>
            {hasPromo && (
              <span className="line-through text-muted-foreground text-sm">
                {formatPrice(product.price_fcfa)}
              </span>
            )}
          </div>
          {/* Boutons Acheter + Panier — toujours visibles */}
          <div className="product-card-actions mt-auto pt-1">
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={handleBuyNow}
              className={cn(
                "flex-1 rounded-xl font-semibold shadow-md",
                "bg-gradient-to-r from-orange-500 to-amber-500 text-white",
                "hover:from-orange-600 hover:to-amber-600",
                "transition-all duration-300"
              )}
              size="sm"
              data-testid={`buy-now-btn-${product.id}`}
            >
              <Zap className="w-4 h-4 mr-1" />
              {t('commerce.buyNow')}
            </Button>
            <Button
              onClick={handleAddToCart}
              variant="outline"
              className={cn(
                "flex-1 rounded-xl font-semibold",
                "border-orange-200 text-orange-600",
                "hover:bg-orange-50 hover:border-orange-400",
                "transition-all duration-300"
              )}
              size="sm"
              data-testid={`add-to-cart-btn-${product.id}`}
            >
              <ShoppingCart className="w-4 h-4 mr-1" />
              {t('commerce.cart')}
            </Button>
          </div>

          {/* Bouton Contacter */}
          {showContactButton && (
            <Button
              onClick={handleContactVendor}
              className={cn(
                "mt-2 w-full rounded-xl py-3 font-semibold shadow-md",
                "bg-gradient-to-r from-fuchsia-600 via-orange-500 to-amber-500 text-white",
                "hover:from-fuchsia-700 hover:via-orange-600 hover:to-amber-600",
                "transition-all duration-300"
              )}
              size="sm"
              data-testid={`contact-vendor-btn-persistent-${product.id}`}
            >
              <MessageCircle className="w-4 h-4 mr-2" />
              {t('commerce.contactSeller')}
            </Button>
          )}
          </div>
        </div>
      </div>
    </Link>
  );
};

export default ProductCard;




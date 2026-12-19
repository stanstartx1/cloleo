import { API_URL } from '../config/api';
import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Store, Package, ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { toast } from 'sonner';
import axios from 'axios';
import ProductCard from '../components/ProductCard';
import { ShopShowcase, ShopExtraPanel, isPromotion } from '../components/ShopShowcase';

const API = API_URL;

const VendorShopPage = () => {
  const { sellerId } = useParams();
  const [tab, setTab] = useState('home');
  const [loading, setLoading] = useState(true);
  const [shop, setShop] = useState(null);
  const [products, setProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const fetchShop = async () => {
      setLoading(true);
      try {
        const [shopRes, productsRes] = await Promise.all([
          axios.get(`${API}/vendor-shop/${sellerId}`, { params: { limit: 1 } })
            .then(res => res.data.shop).catch(async () => (await axios.get(`${API}/users/${sellerId}`)).data),
          axios.get(`${API}/products/seller/${sellerId}`, { params: { status: 'approved' } })
        ]);
        setShop(shopRes);
        setProducts(productsRes.data || []);
        setTotal(productsRes.data?.length || 0);
      } catch (error) {
        console.error('Error fetching shop:', error);
        toast.error('Boutique non trouvée');
      } finally {
        setLoading(false);
      }
    };

    if (sellerId) {
      fetchShop();
    }
  }, [sellerId]);

  const changePage = next => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white" data-testid="vendor-shop-loading">
        {/* Header Skeleton */}
        <div className="bg-gradient-to-r from-orange-500 to-amber-500 py-16">
          <div className="container mx-auto px-4 text-center">
            <Skeleton className="w-24 h-24 mx-auto rounded-full mb-4 bg-white/20" />
            <Skeleton className="h-8 w-48 mx-auto mb-2 bg-white/20" />
            <Skeleton className="h-4 w-64 mx-auto bg-white/20" />
          </div>
        </div>
        {/* Products Skeleton */}
        <div className="container mx-auto px-4 py-8">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => (
              <Skeleton key={i} className="aspect-square rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4" data-testid="vendor-shop-not-found">
        <Store className="w-20 h-20 text-gray-300 mb-4" />
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Vendeur non trouvé</h1>
        <p className="text-gray-500 mb-6 text-center">Cette boutique n'existe pas ou n'est plus disponible.</p>
        <Link to="/">
          <Button className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Retour à l'accueil
          </Button>
        </Link>
      </div>
    );
  }

  const catalog = tab === 'promotions' ? products.filter(isPromotion) : products;
  const pages = Math.max(1, Math.ceil(catalog.length / 12));
  const visible = catalog.slice((page - 1) * 12, page * 12);
  return <div className="shop-catalog min-h-screen" data-testid="vendor-shop-page">
    <ShopShowcase shop={shop} sellerId={sellerId} products={products} total={total} tab={tab}
      onTabChange={value => { setTab(value); setPage(1); }} />
    <ShopExtraPanel tab={tab} sellerId={sellerId} shop={shop} />
    {['home', 'products', 'promotions'].includes(tab) && <>
      {/* Products Section */}
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-xl font-bold"> {tab === 'promotions' ? 'Promotions' : 'Tous les produits'}</h2>
          </div>
          <Link to="/">
            <Button variant="outline" className="hidden md:flex">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Retour à l'accueil
            </Button>
          </Link>
        </div>

        {visible.length > 0 ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
              {visible.map((product) => (
                <ProductCard 
                  key={product.id} 
                  product={product}
                  showSellerInfo={false}
                />
              ))}
            </div>

            {/* Pagination */}
            {pages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-10">
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => changePage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="rounded-full"
                >
                  <ArrowLeft className="w-5 h-5" />
                </Button>
                
                <div className="flex items-center gap-2">
                  {[...Array(Math.min(5, pages))].map((_, i) => {
                    const pageNum = i + 1;
                    return (
                      <button
                        key={pageNum}
                        onClick={() => changePage(pageNum)}
                        className={`w-10 h-10 rounded-full font-medium transition-all ${
                          page === pageNum
                            ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                  {pages > 5 && (
                    <>
                      <span className="px-2 text-gray-400">...</span>
                      <button
                        onClick={() => changePage(pages)}
                        className={`w-10 h-10 rounded-full font-medium transition-all ${
                          page === pages
                            ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {pages}
                      </button>
                    </>
                  )}
                </div>
                
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => changePage(p => Math.min(pages, p + 1))}
                  disabled={page === pages}
                  className="rounded-full"
                >
                  <ArrowRight className="w-5 h-5" />
                </Button>
              </div>
            )}
          </>
        ) : (
          <div className="text-center py-20">
            <Package className="w-20 h-20 mx-auto text-gray-300 mb-4" />
            <h3 className="text-xl font-semibold text-gray-900 mb-2">Aucun produit disponible</h3>
            <p className="text-gray-500 mb-6">Ce vendeur n'a pas encore de produits approuvés.</p>
            <Link to="/">
              <Button className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600">
                Explorer d'autres produits
              </Button>
            </Link>
          </div>
        )}
      </div>
    </>}
    </div>;
};

export default VendorShopPage;

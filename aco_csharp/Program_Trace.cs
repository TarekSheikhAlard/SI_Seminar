using System;

// Ant Colony Optimization (ACO) - TRACE version.
// Same idea as the simple version, but it prints what happens at every step.
// Small on purpose: 5 cities, 3 ants, 2 rounds, so the output is easy to read.
class Program
{
    const int Ants = 3;
    const int Rounds = 2;
    const double Alpha = 1.0;       // how much ants follow pheromone
    const double Beta = 3.0;        // how much ants prefer short roads
    const double Evaporation = 0.5; // 50% of pheromone disappears each round
    const double Q = 100.0;         // amount of pheromone an ant drops

    static Random rnd = new Random(1); // fixed seed: every run gives the same output

    static void Main()
    {
        double[,] city = {
            { 0, 0 }, { 10, 0 }, { 10, 10 }, { 0, 10 }, { 5, 5 }
        };
        int n = city.GetLength(0);

        double[,] dist = new double[n, n];
        double[,] pher = new double[n, n];
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++)
            {
                double dx = city[i, 0] - city[j, 0];
                double dy = city[i, 1] - city[j, 1];
                dist[i, j] = Math.Sqrt(dx * dx + dy * dy);
                pher[i, j] = 1.0;
            }

        Console.WriteLine("=== Distances ===");
        PrintMatrix(dist, n);
        Console.WriteLine("=== Start pheromone (all 1) ===");
        PrintMatrix(pher, n);

        int[] bestTour = null;
        double bestLength = double.MaxValue;

        for (int round = 1; round <= Rounds; round++)
        {
            Console.WriteLine();
            Console.WriteLine("################ ROUND " + round + " ################");

            int[][] tours = new int[Ants][];
            double[] lengths = new double[Ants];

            for (int a = 0; a < Ants; a++)
            {
                Console.WriteLine();
                Console.WriteLine("--- Ant " + a + " ---");
                tours[a] = BuildTour(n, dist, pher);
                lengths[a] = TourLength(tours[a], dist);
                Console.WriteLine("Tour: " + string.Join(" -> ", tours[a]) + " -> " + tours[a][0] +
                                  "   length = " + lengths[a].ToString("F2"));
                if (lengths[a] < bestLength)
                {
                    bestLength = lengths[a];
                    bestTour = tours[a];
                    Console.WriteLine("New best tour!");
                }
            }

            for (int i = 0; i < n; i++)
                for (int j = 0; j < n; j++)
                    pher[i, j] *= (1.0 - Evaporation);
            Console.WriteLine();
            Console.WriteLine("=== Pheromone after evaporation (x " + (1.0 - Evaporation) + ") ===");
            PrintMatrix(pher, n);

            for (int a = 0; a < Ants; a++)
            {
                double drop = Q / lengths[a];
                Console.WriteLine("Ant " + a + " drops " + drop.ToString("F2") + " on each road of its tour");
                for (int k = 0; k < n; k++)
                {
                    int from = tours[a][k];
                    int to = tours[a][(k + 1) % n];
                    pher[from, to] += drop;
                    pher[to, from] += drop;
                }
            }
            Console.WriteLine("=== Pheromone after deposit ===");
            PrintMatrix(pher, n);

            Console.WriteLine("Best so far after round " + round + ": " + bestLength.ToString("F2"));
        }

        Console.WriteLine();
        Console.WriteLine("FINAL best length: " + bestLength.ToString("F2"));
        Console.WriteLine("FINAL best tour:   " + string.Join(" -> ", bestTour) + " -> " + bestTour[0]);
    }

    static int[] BuildTour(int n, double[,] dist, double[,] pher)
    {
        int[] tour = new int[n];
        bool[] visited = new bool[n];

        tour[0] = rnd.Next(n);
        visited[tour[0]] = true;
        Console.WriteLine("Starts at city " + tour[0]);

        for (int step = 1; step < n; step++)
        {
            int current = tour[step - 1];

            double[] score = new double[n];
            double total = 0;
            for (int c = 0; c < n; c++)
            {
                if (visited[c]) continue;
                score[c] = Math.Pow(pher[current, c], Alpha) * Math.Pow(1.0 / dist[current, c], Beta);
                total += score[c];
            }

            // Show the chance of every city that is still free
            Console.Write("At city " + current + ":");
            for (int c = 0; c < n; c++)
                if (!visited[c])
                    Console.Write("  city " + c + " = " + (score[c] / total).ToString("P0"));
            Console.WriteLine();

            double pick = rnd.NextDouble() * total;
            int next = -1;
            for (int c = 0; c < n; c++)
            {
                if (visited[c]) continue;
                next = c;
                pick -= score[c];
                if (pick <= 0) break;
            }

            Console.WriteLine("   -> goes to city " + next);
            tour[step] = next;
            visited[next] = true;
        }
        return tour;
    }

    static double TourLength(int[] tour, double[,] dist)
    {
        double sum = 0;
        for (int k = 0; k < tour.Length; k++)
            sum += dist[tour[k], tour[(k + 1) % tour.Length]];
        return sum;
    }

    static void PrintMatrix(double[,] m, int n)
    {
        for (int i = 0; i < n; i++)
        {
            for (int j = 0; j < n; j++)
                Console.Write(m[i, j].ToString("F2").PadLeft(8));
            Console.WriteLine();
        }
    }
}
